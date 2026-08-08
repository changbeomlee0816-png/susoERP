import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Survey, SurveyResponse } from '../types'
import { getConfig } from '../lib/config'
import { getAdminToken, setAdminToken, removeAdminToken } from './adminKeys'
import { setLegacySchema } from './schemaState'
import type { SaveSurveyResult, Store } from './types'

let client: SupabaseClient | null = null

export function getClient(): SupabaseClient {
  if (client) return client
  const cfg = getConfig().supabase
  if (!cfg) throw new Error('Supabase 설정이 없습니다.')
  client = createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  return client
}

export function resetClient() {
  client = null
}

interface SurveyRow {
  id: string
  title: string
  description: string | null
  thanks_message: string | null
  questions: unknown
  published: boolean
  settings?: unknown
  created_at: string
  updated_at: string
  response_count?: number
}

interface ResponseRow {
  id: string
  survey_id: string
  answers: unknown
  meta: unknown
  created_at: string
}

function toSurvey(row: SurveyRow): Survey {
  return {
    id: row.id,
    title: row.title,
    description: row.description || undefined,
    thanksMessage: row.thanks_message || undefined,
    questions: Array.isArray(row.questions) ? (row.questions as Survey['questions']) : [],
    published: row.published,
    settings:
      row.settings && typeof row.settings === 'object'
        ? (row.settings as Survey['settings'])
        : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function toResponse(row: ResponseRow): SurveyResponse {
  return {
    id: row.id,
    surveyId: row.survey_id,
    answers: Array.isArray(row.answers) ? (row.answers as SurveyResponse['answers']) : [],
    createdAt: row.created_at,
    meta: (row.meta as Record<string, unknown>) || undefined,
  }
}

function requireToken(surveyId: string): string {
  const token = getAdminToken(surveyId)
  if (!token) {
    throw new Error(
      '이 설문의 관리자 키가 이 기기에 없습니다. 설정 화면에서 관리자 키를 가져오세요.',
    )
  }
  return token
}

interface RpcError {
  code?: string
  message?: string
  details?: string
  hint?: string
}

/** 앱이 보낸 인자를 서버 함수가 모르는 경우 (= 서버 스키마가 예전 버전) */
function isMissingFunction(error: RpcError | null): boolean {
  if (!error) return false
  return (
    error.code === 'PGRST202' ||
    /could not find the function/i.test(error.message ?? '') ||
    /does not exist/i.test(error.message ?? '')
  )
}

/** 원문 오류를 병원에서 읽고 조치할 수 있는 문장으로 바꿉니다. */
function explain(error: RpcError | null): string {
  const raw = error?.message ?? ''

  if (isMissingFunction(error)) {
    return '서버에 올려둔 SQL 이 예전 버전입니다. 설정 → SQL 스키마 보기에서 전체 복사 후 Supabase SQL Editor 에서 한 번 더 실행해 주세요.'
  }
  if (error?.code === '42501' || /permission denied/i.test(raw)) {
    return '서버 권한이 없습니다. 설정 → SQL 스키마 보기의 SQL 을 실행했는지 확인해 주세요.'
  }
  if (error?.code === '42P01' || /relation .* does not exist/i.test(raw)) {
    return '서버에 표(table)가 없습니다. 설정 → SQL 스키마 보기의 SQL 을 실행해 주세요.'
  }
  if (/권한이 없습니다/.test(raw)) {
    return '이 설문의 관리자 키가 이 기기에 없습니다. 설정 → 관리자 키에서 키를 가져오세요.'
  }
  if (/failed to fetch|networkerror|load failed/i.test(raw)) {
    return '서버에 연결하지 못했습니다. 인터넷 연결과 설정의 Project URL 을 확인해 주세요.'
  }
  if (/invalid api key|jwt/i.test(raw)) {
    return 'anon key 가 올바르지 않습니다. 설정에서 다시 붙여넣어 주세요.'
  }
  return raw
}

function fail(message: string, error: RpcError | null): never {
  const detail = explain(error)
  throw new Error(detail ? `${message}\n${detail}` : message)
}

/** 여러 기기에서 실시간으로 응답을 모으는 클라우드 저장소 */
export const supabaseStore: Store = {
  mode: 'cloud',

  async listSurveys() {
    const tokens = Object.values(
      JSON.parse(localStorage.getItem('gdys.adminKeys.v1') || '{}') as Record<string, string>,
    ).filter((t) => t && t !== 'local')
    if (tokens.length === 0) return []
    const { data, error } = await getClient().rpc('gdys_list_surveys', { p_tokens: tokens })
    if (error) fail('설문 목록을 불러오지 못했습니다.', error)
    return ((data || []) as SurveyRow[]).map(toSurvey)
  },

  async getPublicSurvey(id) {
    const { data, error } = await getClient().rpc('gdys_public_survey', { p_id: id })
    if (error) fail('설문을 불러오지 못했습니다.', error)
    const rows = (data || []) as SurveyRow[]
    if (rows.length === 0) return null
    return toSurvey(rows[0])
  },

  async createSurvey(survey): Promise<SaveSurveyResult> {
    const base = {
      p_id: survey.id,
      p_title: survey.title,
      p_description: survey.description ?? null,
      p_thanks_message: survey.thanksMessage ?? null,
      p_questions: survey.questions,
      p_published: survey.published,
    }

    const client = getClient()
    let { data, error } = await client.rpc('gdys_create_survey', {
      ...base,
      p_settings: survey.settings ?? {},
    })

    // 서버 SQL 이 예전 버전이면 settings 없이 한 번 더 시도합니다.
    if (isMissingFunction(error)) {
      setLegacySchema(true)
      ;({ data, error } = await client.rpc('gdys_create_survey', base))
    } else if (!error) {
      setLegacySchema(false)
    }

    if (error) fail('설문을 저장하지 못했습니다.', error)
    const adminToken = String(data)
    setAdminToken(survey.id, adminToken)
    return { survey, adminToken }
  },

  async updateSurvey(survey): Promise<SaveSurveyResult> {
    const base = {
      p_id: survey.id,
      p_token: requireToken(survey.id),
      p_title: survey.title,
      p_description: survey.description ?? null,
      p_thanks_message: survey.thanksMessage ?? null,
      p_questions: survey.questions,
      p_published: survey.published,
    }

    const client = getClient()
    let { error } = await client.rpc('gdys_update_survey', {
      ...base,
      p_settings: survey.settings ?? {},
    })

    if (isMissingFunction(error)) {
      setLegacySchema(true)
      ;({ error } = await client.rpc('gdys_update_survey', base))
    } else if (!error) {
      setLegacySchema(false)
    }

    if (error) fail('설문을 수정하지 못했습니다.', error)
    return { survey }
  },

  async deleteSurvey(id) {
    const { error } = await getClient().rpc('gdys_delete_survey', {
      p_id: id,
      p_token: requireToken(id),
    })
    if (error) fail('설문을 삭제하지 못했습니다.', error)
    removeAdminToken(id)
  },

  async submitResponse(response) {
    const { error } = await getClient().rpc('gdys_submit_response', {
      p_survey_id: response.surveyId,
      p_answers: response.answers,
      p_meta: response.meta ?? {},
    })
    if (error) fail('응답을 제출하지 못했습니다.', error)
  },

  async listResponses(surveyId) {
    const { data, error } = await getClient().rpc('gdys_list_responses', {
      p_survey_id: surveyId,
      p_token: requireToken(surveyId),
    })
    if (error) fail('응답을 불러오지 못했습니다.', error)
    return ((data || []) as ResponseRow[]).map(toResponse)
  },

  async countResponses(surveyId) {
    const { data, error } = await getClient().rpc('gdys_count_responses', {
      p_survey_id: surveyId,
      p_token: requireToken(surveyId),
    })
    if (error) fail('응답 수를 불러오지 못했습니다.', error)
    return Number(data ?? 0)
  },

  async deleteResponse(surveyId, responseId) {
    const { error } = await getClient().rpc('gdys_delete_response', {
      p_survey_id: surveyId,
      p_token: requireToken(surveyId),
      p_response_id: responseId,
    })
    if (error) fail('응답을 삭제하지 못했습니다.', error)
  },
}
