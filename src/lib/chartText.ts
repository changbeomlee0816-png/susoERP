import type { Answer, Question, Survey, SurveyResponse } from '../types'

export type ChartFormat = 'detail' | 'oneline' | 'soap'

export function labelOf(question: Question): string {
  return (question.chartLabel || question.title).trim()
}

function optionLabel(question: Question, id: string): string {
  return question.options?.find((o) => o.id === id)?.label ?? id
}

/** 한 문항의 답을 사람이 읽는 문자열로 */
export function formatAnswer(question: Question, answer: Answer | undefined): string {
  if (!answer) return ''
  const { value, text } = answer

  const withText = (base: string) => {
    const extra = (text || '').trim()
    if (!extra) return base
    return base ? `${base}(${extra})` : extra
  }

  switch (question.type) {
    case 'checkbox': {
      const list = Array.isArray(value) ? value.map((v) => optionLabel(question, v)) : []
      return withText(list.join(', '))
    }
    case 'radio':
    case 'select':
      return withText(typeof value === 'string' && value ? optionLabel(question, value) : '')
    case 'yesno':
      if (value === true) return withText('예')
      if (value === false) return withText('아니오')
      return withText('')
    case 'consent':
      return value === true ? '동의' : value === false ? '미동의' : ''
    case 'bmi': {
      const height = typeof value === 'number' ? value : null
      const weight = text ? Number(text) : null
      if (!height || !weight) return ''
      const m = height / 100
      const bmi = Math.round((weight / (m * m)) * 10) / 10
      return `${height}cm / ${weight}kg (BMI ${bmi})`
    }
    case 'signature':
      return typeof value === 'string' && value.startsWith('data:image') ? '서명함' : ''
    case 'scale':
      return value === null || value === undefined || value === ''
        ? ''
        : `${value}/${question.max ?? 10}`
    case 'rating':
      return value === null || value === undefined || value === '' ? '' : `${value}점/5점`
    case 'date':
      return typeof value === 'string' ? value : ''
    default:
      return withText(typeof value === 'number' ? String(value) : ((value as string) || ''))
  }
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(
    d.getMinutes(),
  )}`
}

/** 생년월일에서 만 나이 */
export function ageFrom(birth: string): number | null {
  const d = new Date(birth)
  if (Number.isNaN(d.getTime())) return null
  const now = new Date()
  let age = now.getFullYear() - d.getFullYear()
  const m = now.getMonth() - d.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1
  return age >= 0 && age < 130 ? age : null
}

interface Pair {
  question: Question
  label: string
  text: string
}

function pairs(survey: Survey, response: SurveyResponse): Pair[] {
  const byId = new Map(response.answers.map((a) => [a.questionId, a]))
  return survey.questions
    .filter((q) => q.type !== 'section')
    .map((q) => ({ question: q, label: labelOf(q), text: formatAnswer(q, byId.get(q.id)) }))
    .filter((p) => p.text !== '')
}

function headerLine(survey: Survey, response: SurveyResponse): string {
  const list = pairs(survey, response)
  const pick = (needle: string) =>
    list.find((p) => p.label.includes(needle) || p.question.title.includes(needle))?.text

  const name = pick('성명') || pick('성함') || pick('이름')
  const sex = pick('성별')
  const birth = pick('생년월일')
  const age = birth ? ageFrom(birth) : null

  const who = [name, sex, age !== null ? `만 ${age}세` : birth].filter(Boolean).join(' / ')
  return `[${survey.title}] ${formatDateTime(response.createdAt)}${who ? `\n${who}` : ''}`
}

/** 상세: 섹션 제목을 유지한 채 항목별로 나열 */
function toDetail(survey: Survey, response: SurveyResponse): string {
  const byId = new Map(response.answers.map((a) => [a.questionId, a]))
  const lines: string[] = [headerLine(survey, response), '']

  let pendingSection: string | null = null
  let wroteInSection = false

  for (const q of survey.questions) {
    if (q.type === 'section') {
      pendingSection = q.title
      wroteInSection = false
      continue
    }
    const text = formatAnswer(q, byId.get(q.id))
    if (!text) continue
    if (pendingSection && !wroteInSection) {
      lines.push(`■ ${pendingSection}`)
      wroteInSection = true
    }
    lines.push(`- ${labelOf(q)}: ${text}`)
  }

  return lines.join('\n').trim()
}

/** 한 줄: 차트 한 칸에 그대로 넣을 수 있게 압축 */
function toOneLine(survey: Survey, response: SurveyResponse): string {
  const body = pairs(survey, response)
    .map((p) => `${p.label}: ${p.text.replace(/\s*\n\s*/g, ' ')}`)
    .join(' / ')
  return `[${survey.title} ${formatDateTime(response.createdAt)}] ${body}`
}

const SUBJECTIVE_HINTS = [
  'C.C.',
  '증상',
  'Onset',
  '부위',
  'NRS',
  '동반증상',
  '통증',
  '내원',
  '의견',
]
const HISTORY_HINTS = ['PMHx', '복용약', 'Allergy', '수술력', 'FHx', '흡연', '음주', '항혈전제', '마취', '임신']

/** SOAP: S 에 증상, 그 아래 과거력/복용약을 정리 */
function toSoap(survey: Survey, response: SurveyResponse): string {
  const list = pairs(survey, response)
  const isIn = (hints: string[], p: Pair) =>
    hints.some((h) => p.label.includes(h) || p.question.title.includes(h))

  const subjective = list.filter((p) => isIn(SUBJECTIVE_HINTS, p))
  const history = list.filter((p) => !isIn(SUBJECTIVE_HINTS, p) && isIn(HISTORY_HINTS, p))
  const rest = list.filter((p) => !subjective.includes(p) && !history.includes(p))

  const join = (arr: Pair[]) => arr.map((p) => `  - ${p.label}: ${p.text}`).join('\n')

  const out = [headerLine(survey, response), '', 'S>']
  if (subjective.length) out.push(join(subjective))
  if (history.length) {
    out.push('  # 과거력/복용력')
    out.push(join(history))
  }
  if (rest.length) {
    out.push('  # 기타')
    out.push(join(rest))
  }
  out.push('', 'O>', '', 'A>', '', 'P>', '')
  return out.join('\n')
}

export function toChartText(
  survey: Survey,
  response: SurveyResponse,
  format: ChartFormat,
): string {
  switch (format) {
    case 'oneline':
      return toOneLine(survey, response)
    case 'soap':
      return toSoap(survey, response)
    default:
      return toDetail(survey, response)
  }
}

export function toCsv(survey: Survey, responses: SurveyResponse[]): string {
  const questions = survey.questions.filter((q) => q.type !== 'section')
  const header = ['제출시각', ...questions.map((q) => labelOf(q))]
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`

  const rows = responses.map((r) => {
    const byId = new Map(r.answers.map((a) => [a.questionId, a]))
    return [
      formatDateTime(r.createdAt),
      ...questions.map((q) => formatAnswer(q, byId.get(q.id))),
    ].map(escape)
  })

  // 엑셀에서 한글이 깨지지 않도록 BOM 을 붙입니다.
  return `﻿${[header.map(escape).join(','), ...rows.map((r) => r.join(','))].join('\r\n')}`
}
