import type { Survey, SurveyResponse } from '../types'
import type { SaveSurveyResult, Store } from './types'

const SURVEYS_KEY = 'gdys.surveys.v1'
const RESPONSES_KEY = 'gdys.responses.v1'

function readSurveys(): Survey[] {
  try {
    return JSON.parse(localStorage.getItem(SURVEYS_KEY) || '[]') as Survey[]
  } catch {
    return []
  }
}

function writeSurveys(list: Survey[]) {
  localStorage.setItem(SURVEYS_KEY, JSON.stringify(list))
}

function readResponses(): Record<string, SurveyResponse[]> {
  try {
    return JSON.parse(localStorage.getItem(RESPONSES_KEY) || '{}') as Record<
      string,
      SurveyResponse[]
    >
  } catch {
    return {}
  }
}

function writeResponses(map: Record<string, SurveyResponse[]>) {
  localStorage.setItem(RESPONSES_KEY, JSON.stringify(map))
}

/**
 * 서버 없이 이 브라우저 안에서만 동작하는 저장소입니다.
 * 설문 작성 기기 = 응답 확인 기기 인 경우(원장실 PC + 대기실 태블릿 공유 등)에 쓰고,
 * 여러 기기에서 실시간으로 모으려면 설정에서 Supabase 를 연결하세요.
 */
export const localStore: Store = {
  mode: 'local',

  async listSurveys() {
    return readSurveys().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  },

  async getPublicSurvey(id) {
    const found = readSurveys().find((s) => s.id === id)
    if (!found || !found.published) return null
    return found
  },

  async createSurvey(survey): Promise<SaveSurveyResult> {
    const list = readSurveys()
    list.push(survey)
    writeSurveys(list)
    return { survey, adminToken: 'local' }
  },

  async updateSurvey(survey): Promise<SaveSurveyResult> {
    const list = readSurveys()
    const idx = list.findIndex((s) => s.id === survey.id)
    if (idx === -1) list.push(survey)
    else list[idx] = survey
    writeSurveys(list)
    return { survey }
  },

  async deleteSurvey(id) {
    writeSurveys(readSurveys().filter((s) => s.id !== id))
    const map = readResponses()
    delete map[id]
    writeResponses(map)
  },

  async submitResponse(response) {
    const map = readResponses()
    const list = map[response.surveyId] || []
    list.push(response)
    map[response.surveyId] = list
    writeResponses(map)
  },

  async listResponses(surveyId) {
    const list = readResponses()[surveyId] || []
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },

  async countResponses(surveyId) {
    return (readResponses()[surveyId] || []).length
  },

  async deleteResponse(surveyId, responseId) {
    const map = readResponses()
    map[surveyId] = (map[surveyId] || []).filter((r) => r.id !== responseId)
    writeResponses(map)
  },
}
