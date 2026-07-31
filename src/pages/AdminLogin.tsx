import { useState } from 'react'
import { getConfig } from '../lib/config'
import { isUsingDefaultPassword, signIn, verifyCredentials } from '../lib/auth'

export function AdminLogin({ onSuccess }: { onSuccess: () => void }) {
  const [id, setId] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const ok = await verifyCredentials(id, password)
    setBusy(false)
    if (!ok) {
      setError('아이디 또는 비밀번호가 올바르지 않습니다.')
      setPassword('')
      return
    }
    signIn()
    onSuccess()
  }

  return (
    <div className="center-screen">
      <div className="login-card">
        <div className="login-mark">＋</div>
        <h1 className="login-title">{getConfig().clinicName}</h1>
        <p className="login-sub">관리자 로그인</p>

        <form onSubmit={submit}>
          <input
            className="input"
            placeholder="아이디"
            value={id}
            autoComplete="username"
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(e) => {
              setId(e.target.value)
              setError('')
            }}
          />
          <input
            className="input"
            style={{ marginTop: 10 }}
            type="password"
            placeholder="비밀번호"
            value={password}
            autoComplete="current-password"
            onChange={(e) => {
              setPassword(e.target.value)
              setError('')
            }}
          />
          {error && (
            <p className="hint" style={{ color: 'var(--red)', marginBottom: 0 }}>
              {error}
            </p>
          )}
          <button
            className="btn btn-primary btn-lg btn-block"
            style={{ marginTop: 16 }}
            type="submit"
            disabled={busy || !id || !password}
          >
            로그인
          </button>
        </form>

        {isUsingDefaultPassword() && (
          <p className="hint" style={{ marginTop: 16, textAlign: 'center' }}>
            기본 계정 <code className="inline">admin</code> /{' '}
            <code className="inline">1234</code> · 로그인 후 설정에서 꼭 변경하세요.
          </p>
        )}
        <p className="hint" style={{ marginTop: 10, textAlign: 'center' }}>
          환자용 설문 링크는 로그인 없이 열립니다.
        </p>
      </div>
    </div>
  )
}
