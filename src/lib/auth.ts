/**
 * 관리자 화면 잠금.
 *
 * 서버 없는 정적 사이트이므로 이것은 "화면 잠금" 수준의 보호입니다.
 * 환자 응답의 실제 보호는 설문마다 발급되는 관리자 키(admin_token)가 담당합니다.
 * 관리자 키가 없는 기기에서는 로그인하더라도 설문 목록과 응답이 비어 있습니다.
 */

const CRED_KEY = 'gdys.cred.v1'
const SESSION_KEY = 'gdys.session.v1'

export const DEFAULT_ADMIN_ID = 'admin'
export const DEFAULT_ADMIN_PW = '1234'

interface Cred {
  id: string
  hash: string
}

/** crypto.subtle 을 쓸 수 없는 환경(비보안 컨텍스트)에서의 대체 해시 */
function fallbackHash(text: string): string {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0
    h2 = Math.imul(h2 + c + i, 0x85ebca6b) >>> 0
  }
  return `f${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`
}

export async function hashPassword(password: string): Promise<string> {
  try {
    if (crypto?.subtle) {
      const bytes = new TextEncoder().encode(`gdys::${password}`)
      const digest = await crypto.subtle.digest('SHA-256', bytes)
      return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
    }
  } catch {
    /* 아래 대체 해시 사용 */
  }
  return fallbackHash(`gdys::${password}`)
}

function readCred(): Cred | null {
  try {
    const raw = localStorage.getItem(CRED_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Cred
    if (typeof parsed.id === 'string' && typeof parsed.hash === 'string') return parsed
  } catch {
    /* 무시 */
  }
  return null
}

export function getAdminId(): string {
  return readCred()?.id ?? DEFAULT_ADMIN_ID
}

export async function setCredentials(id: string, password: string): Promise<void> {
  const cred: Cred = { id: id.trim(), hash: await hashPassword(password) }
  localStorage.setItem(CRED_KEY, JSON.stringify(cred))
}

/** 아직 한 번도 바꾸지 않아 기본 비밀번호를 쓰고 있는지 */
export function isUsingDefaultPassword(): boolean {
  return readCred() === null
}

export async function verifyCredentials(id: string, password: string): Promise<boolean> {
  const cred = readCred()
  if (!cred) return id.trim() === DEFAULT_ADMIN_ID && password === DEFAULT_ADMIN_PW
  return id.trim() === cred.id && (await hashPassword(password)) === cred.hash
}

export function isSignedIn(): boolean {
  return localStorage.getItem(SESSION_KEY) === '1'
}

export function signIn(): void {
  localStorage.setItem(SESSION_KEY, '1')
}

export function signOut(): void {
  localStorage.removeItem(SESSION_KEY)
}
