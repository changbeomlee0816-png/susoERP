import type { Survey, SurveyResponse } from '../types'

export interface SaveSurveyResult {
  survey: Survey
  /** 새로 만든 설문이면 관리자 토큰이 함께 돌아옵니다. */
  adminToken?: string
}

export interface Store {
  readonly mode: 'local' | 'cloud'
  listSurveys(): Promise<Survey[]>
  /** 환자용 조회 (published 만) */
  getPublicSurvey(id: string): Promise<Survey | null>
  createSurvey(survey: Survey): Promise<SaveSurveyResult>
  updateSurvey(survey: Survey): Promise<SaveSurveyResult>
  deleteSurvey(id: string): Promise<void>
  submitResponse(response: SurveyResponse): Promise<void>
  listResponses(surveyId: string): Promise<SurveyResponse[]>
  countResponses(surveyId: string): Promise<number>
  deleteResponse(surveyId: string, responseId: string): Promise<void>
}
