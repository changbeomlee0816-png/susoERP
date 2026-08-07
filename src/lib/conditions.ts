import type { Answer, Condition, Question } from '../types'

/** 조건이 충족되어 이 문항을 보여줘야 하는지 */
export function isVisible(question: Question, answers: Record<string, Answer>): boolean {
  const cond = question.showIf
  if (!cond?.questionId) return true

  const answer = answers[cond.questionId]
  const value = answer?.value ?? null

  const hasAnswer =
    value !== null &&
    value !== undefined &&
    value !== '' &&
    !(Array.isArray(value) && value.length === 0)

  switch (cond.operator) {
    case 'answered':
      return hasAnswer
    case 'equals':
      if (typeof value === 'boolean') return String(value) === String(cond.value)
      return String(value ?? '') === String(cond.value ?? '')
    case 'not_equals':
      if (!hasAnswer) return false
      return String(value ?? '') !== String(cond.value ?? '')
    case 'includes':
      return Array.isArray(value) && value.includes(String(cond.value))
    case 'gte':
      return typeof value === 'number' && value >= Number(cond.value)
    case 'lte':
      return typeof value === 'number' && value <= Number(cond.value)
    default:
      return true
  }
}

/** 화면에 보이는 문항만 남깁니다. (숨은 문항의 답은 제출에서도 빠집니다) */
export function visibleQuestions(
  questions: Question[],
  answers: Record<string, Answer>,
): Question[] {
  return questions.filter((q) => isVisible(q, answers))
}

/** 조건에 쓸 수 있는 앞쪽 문항들 (자기 자신과 뒤쪽은 제외) */
export function conditionSources(questions: Question[], selfId: string): Question[] {
  const index = questions.findIndex((q) => q.id === selfId)
  return questions
    .slice(0, index === -1 ? questions.length : index)
    .filter((q) => q.type !== 'section' && q.type !== 'signature')
}

export function describeCondition(
  condition: Condition | undefined,
  questions: Question[],
): string {
  if (!condition?.questionId) return '항상 표시'
  const source = questions.find((q) => q.id === condition.questionId)
  if (!source) return '조건 문항 없음'

  const label = source.chartLabel || source.title
  const optionLabel =
    source.options?.find((o) => o.id === condition.value)?.label ?? String(condition.value ?? '')

  switch (condition.operator) {
    case 'answered':
      return `'${label}' 에 답한 경우`
    case 'equals':
      return `'${label}' 이(가) "${optionLabel}" 인 경우`
    case 'not_equals':
      return `'${label}' 이(가) "${optionLabel}" 이 아닌 경우`
    case 'includes':
      return `'${label}' 에서 "${optionLabel}" 을(를) 고른 경우`
    case 'gte':
      return `'${label}' 이(가) ${condition.value} 이상인 경우`
    case 'lte':
      return `'${label}' 이(가) ${condition.value} 이하인 경우`
    default:
      return '항상 표시'
  }
}
