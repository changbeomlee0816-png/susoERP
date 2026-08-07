const PREFIX = 'gdys.read.'

/** 관리자가 이미 확인한 응답 id (이 기기 기준) */
function read(surveyId: string): Set<string> {
  try {
    const raw = localStorage.getItem(`${PREFIX}${surveyId}`)
    return new Set(raw ? (JSON.parse(raw) as string[]) : [])
  } catch {
    return new Set()
  }
}

function write(surveyId: string, ids: Set<string>) {
  try {
    // 무한정 쌓이지 않도록 최근 3000건만 유지합니다.
    const list = [...ids].slice(-3000)
    localStorage.setItem(`${PREFIX}${surveyId}`, JSON.stringify(list))
  } catch {
    /* 무시 */
  }
}

export function getReadIds(surveyId: string): Set<string> {
  return read(surveyId)
}

export function markRead(surveyId: string, responseId: string): void {
  const ids = read(surveyId)
  if (ids.has(responseId)) return
  ids.add(responseId)
  write(surveyId, ids)
}

export function markAllRead(surveyId: string, responseIds: string[]): void {
  const ids = read(surveyId)
  responseIds.forEach((id) => ids.add(id))
  write(surveyId, ids)
}

export function unreadCount(surveyId: string, responseIds: string[]): number {
  const ids = read(surveyId)
  return responseIds.filter((id) => !ids.has(id)).length
}
