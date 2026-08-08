import { useState } from 'react'
import { ConfirmSheet, NavBar, Sheet, useCopy, useToast } from '../components/ui'
import {
  clearSupabaseConfig,
  getConfig,
  getConfigSource,
  isCloudMode,
  saveConfig,
} from '../lib/config'
import {
  getAdminId,
  isUsingDefaultPassword,
  setCredentials,
  signOut,
  verifyCredentials,
} from '../lib/auth'
import { exportAdminKeys, importAdminKeys } from '../store/adminKeys'
import { isLegacySchema, setLegacySchema } from '../store/schemaState'
import { resetClient } from '../store/supabaseStore'
import SCHEMA_SQL from '../../supabase/schema.sql?raw'

export function Settings({
  navigate,
  onSignOut,
}: {
  navigate: (to: string) => void
  onSignOut: () => void
}) {
  const cfg = getConfig()
  const [clinicName, setClinicName] = useState(cfg.clinicName)
  const [url, setUrl] = useState(cfg.supabase?.url || '')
  const [anonKey, setAnonKey] = useState(cfg.supabase?.anonKey || '')
  const [showSql, setShowSql] = useState(false)
  const [showKeys, setShowKeys] = useState(false)
  const [importText, setImportText] = useState('')
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [showAccount, setShowAccount] = useState(false)
  const [accountId, setAccountId] = useState(getAdminId())
  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [newPw2, setNewPw2] = useState('')
  const [accountError, setAccountError] = useState('')
  const copy = useCopy()
  const toast = useToast()
  const cloud = isCloudMode()
  const source = getConfigSource()

  const saveClinic = () => {
    saveConfig({ clinicName: clinicName.trim() || '병원' })
    toast('저장했습니다')
  }

  const connect = () => {
    const trimmedUrl = url.trim().replace(/\/+$/, '')
    const trimmedKey = anonKey.trim()
    if (!/^https:\/\/[a-z0-9.-]+$/i.test(trimmedUrl)) {
      toast('Project URL 형식을 확인해 주세요. (https://xxxx.supabase.co)')
      return
    }
    if (trimmedKey.length < 20) {
      toast('anon public key 를 다시 확인해 주세요.')
      return
    }
    saveConfig({
      clinicName: clinicName.trim() || '병원',
      supabase: { url: trimmedUrl, anonKey: trimmedKey },
    })
    resetClient()
    toast('서버를 연결했습니다')
    setTimeout(() => location.reload(), 600)
  }

  const disconnect = () => {
    clearSupabaseConfig()
    resetClient()
    setConfirmDisconnect(false)
    setTimeout(() => location.reload(), 300)
  }

  const saveAccount = async () => {
    setAccountError('')
    if (!accountId.trim()) {
      setAccountError('아이디를 입력해 주세요.')
      return
    }
    if (!(await verifyCredentials(getAdminId(), currentPw))) {
      setAccountError('현재 비밀번호가 올바르지 않습니다.')
      return
    }
    if (newPw.length < 4) {
      setAccountError('새 비밀번호는 4자 이상으로 정해 주세요.')
      return
    }
    if (newPw !== newPw2) {
      setAccountError('새 비밀번호가 서로 다릅니다.')
      return
    }
    await setCredentials(accountId, newPw)
    setCurrentPw('')
    setNewPw('')
    setNewPw2('')
    setShowAccount(false)
    toast('관리자 계정을 변경했습니다')
  }

  const doSignOut = () => {
    signOut()
    onSignOut()
    navigate('/')
  }

  const doImport = () => {
    try {
      const n = importAdminKeys(importText.trim())
      toast(`관리자 키 ${n}개를 가져왔습니다`)
      setImportText('')
      setShowKeys(false)
      setTimeout(() => location.reload(), 600)
    } catch {
      toast('형식이 올바르지 않습니다.')
    }
  }

  const configJson = JSON.stringify(
    { clinicName: clinicName.trim(), supabase: { url: url.trim(), anonKey: anonKey.trim() } },
    null,
    2,
  )

  return (
    <div className="app">
      <NavBar
        title="설정"
        left={
          <button className="btn-plain icon-btn" onClick={() => navigate('/')}>
            ‹ 목록
          </button>
        }
      />

      <div className="container narrow">
        <div className="section-label">관리자 계정</div>
        <div className="card">
          <div className="card-pad">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="field-label" style={{ marginBottom: 2 }}>
                  {getAdminId()}
                </div>
                <p className="hint" style={{ margin: 0 }}>
                  이 브라우저에서 관리자 화면을 열 때 쓰는 계정입니다.
                </p>
              </div>
              {isUsingDefaultPassword() && <span className="badge">기본 비밀번호</span>}
            </div>
            {isUsingDefaultPassword() && (
              <p className="hint" style={{ color: 'var(--orange)', margin: '10px 0 0' }}>
                아직 기본 비밀번호(1234)를 쓰고 있습니다. 원내 공용 PC라면 꼭 변경하세요.
              </p>
            )}
          </div>
          <div className="field">
            <div className="btn-row">
              <button className="btn btn-small btn-primary" onClick={() => setShowAccount(true)}>
                아이디·비밀번호 변경
              </button>
              <button className="btn btn-small" onClick={doSignOut}>
                로그아웃
              </button>
            </div>
            <p className="hint" style={{ margin: '10px 0 0' }}>
              이 잠금은 화면 보호용입니다. 진료기록의 실제 보호는 아래 관리자 키가 담당합니다.
            </p>
          </div>
        </div>

        <div className="section-label">병원 이름</div>
        <div className="card">
          <div className="field">
            <input
              className="input"
              value={clinicName}
              onChange={(e) => setClinicName(e.target.value)}
              placeholder="강동유외과"
            />
            <p className="hint" style={{ margin: '8px 0 0' }}>
              환자 설문 화면 상단에 표시됩니다.
            </p>
            <button className="btn btn-small btn-primary" style={{ marginTop: 10 }} onClick={saveClinic}>
              저장
            </button>
          </div>
        </div>

        <div className="section-label">응답 저장 방식</div>
        <div className="card">
          <div className="card-pad">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <span className={`badge ${cloud ? 'green' : 'gray'}`}>
                {cloud ? '서버 연결됨' : '이 기기에만 저장'}
              </span>
              {cloud && source === 'baked' && <span className="badge blue">배포에 포함됨</span>}
            </div>

            {cloud && isLegacySchema() && (
              <div className="notice warn" style={{ margin: '10px 0 0' }}>
                <span>
                  서버 SQL 이 예전 버전입니다. 아래 <strong>SQL 스키마 보기 → 전체 복사</strong> 후
                  Supabase SQL Editor 에서 한 번 더 실행해 주세요. 기존 설문과 응답은 그대로
                  유지됩니다.
                </span>
                <button className="btn btn-small btn-primary" onClick={() => setShowSql(true)}>
                  SQL 열기
                </button>
              </div>
            )}
            <p className="hint" style={{ margin: 0 }}>
              {cloud
                ? '환자가 어느 기기에서 제출해도 이 화면에서 바로 확인됩니다.'
                : '지금은 서버 없이 이 브라우저에만 저장됩니다. 아래에서 무료 Supabase 프로젝트를 연결하면 여러 기기에서 실시간으로 응답을 모을 수 있습니다.'}
            </p>
          </div>

          <div className="field">
            <label className="field-label">Project URL</label>
            <input
              className="input"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://xxxxxxxx.supabase.co"
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <div className="field">
            <label className="field-label">anon public key</label>
            <textarea
              className="textarea"
              style={{ minHeight: 72, fontSize: 13 }}
              value={anonKey}
              onChange={(e) => setAnonKey(e.target.value)}
              placeholder="eyJhbGciOi..."
              autoComplete="off"
              spellCheck={false}
            />
            <p className="hint" style={{ margin: '8px 0 0' }}>
              Supabase 대시보드 → Project Settings → API 에서 복사합니다. anon key 는 공개용 키이며,
              아래 SQL 을 실행하면 테이블 직접 접근이 차단됩니다.
            </p>
          </div>
          <div className="field">
            <div className="btn-row">
              <button className="btn btn-primary" onClick={connect}>
                서버 연결
              </button>
              <button className="btn" onClick={() => setShowSql(true)}>
                SQL 스키마 보기
              </button>
              {cloud && (
                <button className="btn btn-danger" onClick={() => setConfirmDisconnect(true)}>
                  연결 해제
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="section-label">연결 순서</div>
        <div className="card card-pad">
          <ol className="hint" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.9 }}>
            <li>
              <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">
                supabase.com
              </a>{' '}
              에서 무료 프로젝트를 만듭니다.
            </li>
            <li>SQL Editor 에 아래 &lsquo;SQL 스키마 보기&rsquo; 내용을 붙여넣고 Run 합니다.</li>
            <li>Project Settings → API 의 URL 과 anon key 를 위에 붙여넣고 &lsquo;서버 연결&rsquo;.</li>
            <li>설문을 만들고 링크를 환자에게 보내면 응답이 실시간으로 들어옵니다.</li>
          </ol>
        </div>

        <div className="section-label">관리자 키</div>
        <div className="card">
          <div className="card-pad">
            <p className="hint" style={{ margin: 0 }}>
              설문마다 발급되는 관리자 키는 이 기기에만 저장됩니다. 다른 기기(원장님 휴대폰 등)에서도
              응답을 보려면 아래에서 키를 복사해 옮기세요. 이 키가 없으면 아무도 응답을 볼 수 없습니다.
            </p>
          </div>
          <div className="field">
            <div className="btn-row">
              <button
                className="btn btn-small"
                onClick={() => void copy(exportAdminKeys(), '관리자 키를 복사했습니다')}
              >
                키 복사 (백업)
              </button>
              <button className="btn btn-small" onClick={() => setShowKeys(true)}>
                키 가져오기
              </button>
            </div>
          </div>
        </div>

        {cloud && (
          <>
            <div className="section-label">링크 짧게 만들기 (선택)</div>
            <div className="card card-pad">
              <p className="hint" style={{ marginTop: 0 }}>
                아래 내용을 저장소의 <code className="inline">public/config.json</code> 파일로
                커밋하면, 환자 링크에서 서버 설정 부분(<code className="inline">?cfg=…</code>)이
                사라져 링크가 훨씬 짧아집니다.
              </p>
              <pre className="chart-box" style={{ maxHeight: 200 }}>
                {configJson}
              </pre>
              <button
                className="btn btn-small btn-primary"
                style={{ marginTop: 10 }}
                onClick={() => void copy(configJson, 'config.json 내용을 복사했습니다')}
              >
                복사
              </button>
            </div>
          </>
        )}
      </div>

      <Sheet open={showSql} onClose={() => setShowSql(false)} title="Supabase SQL 스키마">
        <p className="hint" style={{ marginTop: 0 }}>
          Supabase 대시보드 → SQL Editor 에 붙여넣고 Run 하세요. 여러 번 실행해도 안전합니다.
        </p>
        <button
          className="btn btn-primary btn-block"
          style={{ margin: '12px 0 8px' }}
          onClick={() => void copy(SCHEMA_SQL, 'SQL 을 복사했습니다')}
        >
          SQL 전체 복사
        </button>
        {isLegacySchema() && (
          <button
            className="btn btn-block"
            style={{ marginBottom: 12 }}
            onClick={() => {
              setLegacySchema(false)
              setShowSql(false)
              toast('확인했습니다. 다시 예전 버전이면 안내가 또 표시됩니다.')
            }}
          >
            실행 완료했습니다
          </button>
        )}
        <pre className="chart-box" style={{ maxHeight: '50dvh' }}>
          {SCHEMA_SQL}
        </pre>
      </Sheet>

      <Sheet
        open={showAccount}
        onClose={() => setShowAccount(false)}
        title="아이디·비밀번호 변경"
      >
        <div style={{ marginTop: 10 }}>
          <label className="field-label">아이디</label>
          <input
            className="input"
            value={accountId}
            autoComplete="username"
            onChange={(e) => setAccountId(e.target.value)}
          />
        </div>
        <div style={{ marginTop: 12 }}>
          <label className="field-label">현재 비밀번호</label>
          <input
            className="input"
            type="password"
            value={currentPw}
            autoComplete="current-password"
            onChange={(e) => setCurrentPw(e.target.value)}
          />
        </div>
        <div style={{ marginTop: 12 }}>
          <label className="field-label">새 비밀번호</label>
          <input
            className="input"
            type="password"
            value={newPw}
            autoComplete="new-password"
            onChange={(e) => setNewPw(e.target.value)}
          />
        </div>
        <div style={{ marginTop: 12 }}>
          <label className="field-label">새 비밀번호 확인</label>
          <input
            className="input"
            type="password"
            value={newPw2}
            autoComplete="new-password"
            onChange={(e) => setNewPw2(e.target.value)}
          />
        </div>
        {accountError && (
          <p className="hint" style={{ color: 'var(--red)', marginBottom: 0 }}>
            {accountError}
          </p>
        )}
        <button
          className="btn btn-primary btn-block"
          style={{ marginTop: 16 }}
          onClick={() => void saveAccount()}
        >
          변경하기
        </button>
      </Sheet>

      <Sheet open={showKeys} onClose={() => setShowKeys(false)} title="관리자 키 가져오기">
        <p className="hint" style={{ marginTop: 0 }}>
          다른 기기에서 복사한 관리자 키(JSON)를 붙여넣으세요.
        </p>
        <textarea
          className="textarea"
          style={{ minHeight: 160, fontSize: 13, marginTop: 10 }}
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder='{"abc123": "0000-...."}'
        />
        <button
          className="btn btn-primary btn-block"
          style={{ marginTop: 12 }}
          onClick={doImport}
          disabled={!importText.trim()}
        >
          가져오기
        </button>
      </Sheet>

      <ConfirmSheet
        open={confirmDisconnect}
        title="서버 연결을 해제할까요?"
        message="서버의 데이터는 지워지지 않습니다. 이 기기에서 서버를 바라보지 않게 될 뿐입니다."
        confirmLabel="연결 해제"
        onConfirm={disconnect}
        onCancel={() => setConfirmDisconnect(false)}
      />
    </div>
  )
}
