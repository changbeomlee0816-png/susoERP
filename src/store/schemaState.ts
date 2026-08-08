const LS_KEY = 'gdys.legacySchema.v1'

type Listener = (legacy: boolean) => void

const listeners = new Set<Listener>()

/**
 * 서버(Supabase)에 예전 버전 스키마가 올라가 있는 상태인지.
 *
 * 예전 스키마에서도 앱은 그대로 동작하지만, 설문의 '단계별 진행 / 임시 저장' 설정은
 * 서버에 저장되지 않습니다. 설정 화면에서 SQL 을 한 번 더 실행하면 해결됩니다.
 */
export function isLegacySchema(): boolean {
  return localStorage.getItem(LS_KEY) === '1'
}

export function setLegacySchema(legacy: boolean): void {
  const current = isLegacySchema()
  if (current === legacy) return
  if (legacy) localStorage.setItem(LS_KEY, '1')
  else localStorage.removeItem(LS_KEY)
  listeners.forEach((fn) => fn(legacy))
}

export function onSchemaStateChange(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
