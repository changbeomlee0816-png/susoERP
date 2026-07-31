const LS_KEY = 'gdys.adminKeys.v1'

type KeyMap = Record<string, string>

function read(): KeyMap {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || '{}') as KeyMap
  } catch {
    return {}
  }
}

export function getAdminToken(surveyId: string): string | undefined {
  return read()[surveyId]
}

export function setAdminToken(surveyId: string, token: string) {
  const map = read()
  map[surveyId] = token
  localStorage.setItem(LS_KEY, JSON.stringify(map))
}

export function removeAdminToken(surveyId: string) {
  const map = read()
  delete map[surveyId]
  localStorage.setItem(LS_KEY, JSON.stringify(map))
}

export function exportAdminKeys(): string {
  return JSON.stringify(read(), null, 2)
}

/** 다른 기기에서 관리하려면 이 백업을 가져오면 됩니다. */
export function importAdminKeys(json: string): number {
  const incoming = JSON.parse(json) as KeyMap
  const map = read()
  let added = 0
  for (const [id, token] of Object.entries(incoming)) {
    if (typeof token === 'string') {
      if (map[id] !== token) added += 1
      map[id] = token
    }
  }
  localStorage.setItem(LS_KEY, JSON.stringify(map))
  return added
}
