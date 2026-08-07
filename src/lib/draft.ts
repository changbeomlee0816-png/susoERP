import type { Answer } from '../types'

const PREFIX = 'gdys.draft.'
const MAX_AGE_MS = 1000 * 60 * 60 * 12 // 12시간이 지난 임시 저장은 버립니다.

interface Draft {
  savedAt: number
  answers: Record<string, Answer>
}

/** 환자가 작성 중인 내용을 그 기기에만 임시 저장합니다. */
export function saveDraft(surveyId: string, answers: Record<string, Answer>): void {
  try {
    const draft: Draft = { savedAt: Date.now(), answers }
    localStorage.setItem(`${PREFIX}${surveyId}`, JSON.stringify(draft))
  } catch {
    /* 저장 공간이 없으면 조용히 넘어갑니다 */
  }
}

export function loadDraft(surveyId: string): Record<string, Answer> | null {
  try {
    const raw = localStorage.getItem(`${PREFIX}${surveyId}`)
    if (!raw) return null
    const draft = JSON.parse(raw) as Draft
    if (!draft?.answers || Date.now() - draft.savedAt > MAX_AGE_MS) {
      clearDraft(surveyId)
      return null
    }
    return draft.answers
  } catch {
    return null
  }
}

export function clearDraft(surveyId: string): void {
  try {
    localStorage.removeItem(`${PREFIX}${surveyId}`)
  } catch {
    /* 무시 */
  }
}
