import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

/* ── 토스트 ────────────────────────────────────────────────────── */
const ToastCtx = createContext<(message: string) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null)

  const show = useCallback((m: string) => setMessage(m), [])

  useEffect(() => {
    if (message === null) return
    // 안내가 긴 오류 메시지는 읽을 시간을 더 줍니다.
    const t = setTimeout(() => setMessage(null), message.length > 40 ? 7000 : 2000)
    return () => clearTimeout(t)
  }, [message])

  return (
    <ToastCtx.Provider value={show}>
      {children}
      {message !== null && (
        <div className="toast" onClick={() => setMessage(null)}>
          {message}
        </div>
      )}
    </ToastCtx.Provider>
  )
}

export function useToast() {
  return useContext(ToastCtx)
}

/* ── 클립보드 ──────────────────────────────────────────────────── */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* 아래 폴백으로 */
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

export function useCopy() {
  const toast = useToast()
  return useCallback(
    async (text: string, label = '복사했습니다') => {
      const ok = await copyText(text)
      toast(ok ? label : '복사에 실패했습니다. 길게 눌러 직접 복사해 주세요.')
      return ok
    },
    [toast],
  )
}

/* ── 시트(모달) ───────────────────────────────────────────────── */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="sheet-grabber" />
        {title && <h2>{title}</h2>}
        {children}
      </div>
    </div>
  )
}

/* ── 확인 다이얼로그 ──────────────────────────────────────────── */
export function ConfirmSheet({
  open,
  title,
  message,
  confirmLabel = '삭제',
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  message?: string
  confirmLabel?: string
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Sheet open={open} onClose={onCancel} title={title}>
      {message && <p className="hint" style={{ marginTop: 0 }}>{message}</p>}
      <div className="btn-row" style={{ marginTop: 18 }}>
        <button className="btn btn-primary grow" style={{ flex: 1 }} onClick={onCancel}>
          취소
        </button>
        <button className="btn btn-danger" style={{ flex: 1 }} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  )
}

/* ── 토글 ─────────────────────────────────────────────────────── */
export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`switch${checked ? ' on' : ''}`}
      onClick={() => onChange(!checked)}
    />
  )
}

/* ── 세그먼티드 컨트롤 ────────────────────────────────────────── */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          className={value === o.value ? 'on' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ── 네비게이션 바 ────────────────────────────────────────────── */
export function NavBar({
  title,
  left,
  right,
}: {
  title: string
  left?: ReactNode
  right?: ReactNode
}) {
  return (
    <div className="nav">
      <div className="nav-inner">
        <div className="nav-side">{left}</div>
        <div className="nav-title">{title}</div>
        <div className="nav-side right">{right}</div>
      </div>
    </div>
  )
}

/* ── 링크 복사 박스 ───────────────────────────────────────────── */
export function LinkBox({ url }: { url: string }) {
  const copy = useCopy()
  const [done, setDone] = useState(false)

  const onCopy = async () => {
    const ok = await copy(url, '링크를 복사했습니다')
    if (ok) {
      setDone(true)
      setTimeout(() => setDone(false), 1800)
    }
  }

  return (
    <div className="link-box">
      <span className="link-text" title={url}>
        {url}
      </span>
      <button className={`btn btn-small ${done ? 'btn-success' : 'btn-primary'}`} onClick={onCopy}>
        {done ? '복사됨' : '링크 복사'}
      </button>
    </div>
  )
}

/* ── 로딩 ─────────────────────────────────────────────────────── */
export function Loading({ text = '불러오는 중' }: { text?: string }) {
  return (
    <div className="empty">
      <div className="spinner" />
      <p style={{ marginTop: 14 }}>{text}</p>
    </div>
  )
}

/* ── 화면 폭 감지 ─────────────────────────────────────────────── */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)

  useEffect(() => {
    const mql = window.matchMedia(query)
    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches)
    setMatches(mql.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [query])

  return matches
}

/** 데스크톱(마스터-디테일 레이아웃) 여부 */
export function useIsDesktop(): boolean {
  return useMediaQuery('(min-width: 900px)')
}

/* ── 해시 라우터 ──────────────────────────────────────────────── */
export function useHashRoute(): [string, (to: string) => void] {
  const [hash, setHash] = useState(() => window.location.hash.replace(/^#/, '') || '/')

  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash.replace(/^#/, '') || '/')
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const navigate = useCallback((to: string) => {
    window.location.hash = to
  }, [])

  return useMemo(() => [hash, navigate], [hash, navigate])
}
