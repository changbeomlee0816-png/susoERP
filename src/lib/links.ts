import { encodeSupabaseConfig, getConfig, getConfigSource } from './config'

/**
 * 환자에게 보낼 설문 링크.
 *
 * 서버(Supabase) 설정이 이 기기의 브라우저에만 저장된 상태라면,
 * 환자 기기에서도 같은 서버를 바라보도록 설정을 링크에 함께 실어 보냅니다.
 * (anon key 는 공개용 키이며, RLS 로 테이블 직접 접근이 막혀 있습니다.)
 * public/config.json 으로 배포에 설정을 넣어두면 링크가 짧아집니다.
 */
export function patientUrl(surveyId: string): string {
  const base = `${location.origin}${location.pathname}`
  const cfg = getConfig().supabase
  const needsConfig = Boolean(cfg) && getConfigSource() !== 'baked'
  const query = needsConfig && cfg ? `?cfg=${encodeSupabaseConfig(cfg)}` : ''
  return `${base}${query}#/s/${surveyId}`
}

export function adminUrl(path: string): string {
  return `${location.origin}${location.pathname}#${path}`
}
