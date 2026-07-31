import type { AppConfig, SupabaseConfig } from '../types'

const LS_KEY = 'gdys.config.v1'
const DEFAULT_CLINIC = '강동유외과'

export type ConfigSource = 'none' | 'url' | 'local' | 'baked'

let cached: AppConfig | null = null
let source: ConfigSource = 'none'

/** 서버 설정이 어디에서 왔는지 (환자 링크에 설정을 실어야 하는지 판단용) */
export function getConfigSource(): ConfigSource {
  getConfig()
  return source
}

function decode(s: string): SupabaseConfig | null {
  try {
    const json = decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))
    const parsed = JSON.parse(json)
    if (typeof parsed?.url === 'string' && typeof parsed?.anonKey === 'string') return parsed
  } catch {
    /* 잘못된 값은 무시 */
  }
  return null
}

export function encodeSupabaseConfig(cfg: SupabaseConfig): string {
  const json = JSON.stringify({ url: cfg.url, anonKey: cfg.anonKey })
  return btoa(unescape(encodeURIComponent(json)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

/**
 * 우선순위
 * 1) URL 의 ?cfg= (환자 링크에 서버 정보를 실어 보낼 때)
 * 2) localStorage (관리자가 이 기기에서 설정한 값)
 * 3) 빌드에 포함된 public/config.json (아래 loadBakedConfig 로 비동기 병합)
 */
export function getConfig(): AppConfig {
  if (cached) return cached
  let supabase: SupabaseConfig | undefined

  const params = new URLSearchParams(location.search)
  const fromUrl = params.get('cfg')
  if (fromUrl) {
    const decoded = decode(fromUrl)
    if (decoded) {
      supabase = decoded
      source = 'url'
    }
  }

  if (!supabase) {
    try {
      const raw = localStorage.getItem(LS_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as AppConfig
        if (parsed.supabase?.url && parsed.supabase?.anonKey) {
          supabase = parsed.supabase
          source = 'local'
        }
      }
    } catch {
      /* 무시 */
    }
  }

  cached = { supabase, clinicName: readClinicName() }
  return cached
}

function readClinicName(): string {
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as AppConfig
      if (parsed.clinicName) return parsed.clinicName
    }
  } catch {
    /* 무시 */
  }
  return DEFAULT_CLINIC
}

export function saveConfig(next: Partial<AppConfig>) {
  const merged: AppConfig = { ...getConfig(), ...next }
  localStorage.setItem(LS_KEY, JSON.stringify(merged))
  cached = merged
  if (merged.supabase && source !== 'baked') source = 'local'
}

export function clearSupabaseConfig() {
  const current = getConfig()
  const next: AppConfig = { clinicName: current.clinicName }
  localStorage.setItem(LS_KEY, JSON.stringify(next))
  cached = next
  source = 'none'
}

/** 저장소에 아무 설정이 없을 때만 배포에 포함된 config.json 을 읽어옵니다. */
export async function loadBakedConfig(): Promise<void> {
  if (getConfig().supabase) return
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}config.json`, { cache: 'no-store' })
    if (!res.ok) return
    const parsed = (await res.json()) as { supabase?: SupabaseConfig; clinicName?: string }
    if (parsed?.supabase?.url && parsed?.supabase?.anonKey) {
      cached = {
        supabase: parsed.supabase,
        clinicName: parsed.clinicName || getConfig().clinicName,
      }
      source = 'baked'
    }
  } catch {
    /* config.json 이 없으면 로컬 모드로 동작 */
  }
}

export function isCloudMode(): boolean {
  return Boolean(getConfig().supabase)
}
