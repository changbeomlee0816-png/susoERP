export const MAX_QUESTIONS = 50

export type QuestionType =
  | 'section' // 안내문 / 구분선 (응답 없음)
  | 'short_text'
  | 'long_text'
  | 'number'
  | 'radio'
  | 'checkbox'
  | 'select'
  | 'yesno'
  | 'scale' // NRS 0~10 등 숫자 척도
  | 'rating' // 별점 1~5
  | 'date'
  | 'consent' // 동의 체크

export interface QuestionOption {
  id: string
  label: string
  /** 선택 시 직접 입력 칸을 함께 보여줍니다. (예: 기타 ____) */
  allowText?: boolean
}

export interface Question {
  id: string
  type: QuestionType
  title: string
  /** 문항 아래 회색 보조 설명 */
  description?: string
  required?: boolean
  options?: QuestionOption[]
  placeholder?: string
  /** number / scale 용 */
  min?: number
  max?: number
  step?: number
  minLabel?: string
  maxLabel?: string
  /** 차트에 붙여넣을 때 쓰는 짧은 라벨. 비우면 title 사용 */
  chartLabel?: string
}

export interface Survey {
  id: string
  title: string
  description?: string
  /** 제출 완료 화면 문구 */
  thanksMessage?: string
  questions: Question[]
  published: boolean
  createdAt: string
  updatedAt: string
}

/** 관리자만 갖는 비밀 값. 링크에는 절대 포함되지 않습니다. */
export interface SurveyAdminKey {
  surveyId: string
  adminToken: string
}

export type AnswerValue = string | number | string[] | boolean | null

export interface Answer {
  questionId: string
  value: AnswerValue
  /** '기타' 등 직접 입력 텍스트 */
  text?: string
}

export interface SurveyResponse {
  id: string
  surveyId: string
  answers: Answer[]
  createdAt: string
  meta?: Record<string, unknown>
}

export interface SupabaseConfig {
  url: string
  anonKey: string
}

export interface AppConfig {
  supabase?: SupabaseConfig
  clinicName: string
}
