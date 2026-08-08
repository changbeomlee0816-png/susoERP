import { useCallback, useEffect, useState } from 'react'
import { ConfirmSheet, LinkBox, Loading, NavBar, Sheet, useToast } from '../components/ui'
import { getConfig, isCloudMode } from '../lib/config'
import { shortId } from '../lib/id'
import { newSurveyFromTemplate, TEMPLATES } from '../lib/templates'
import { patientUrl } from '../lib/links'
import { getStore } from '../store'
import { setAdminToken } from '../store/adminKeys'
import { isLegacySchema, onSchemaStateChange } from '../store/schemaState'
import type { Survey } from '../types'

interface Row {
  survey: Survey
  count: number
}

export function AdminHome({ navigate }: { navigate: (to: string) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [shareTarget, setShareTarget] = useState<Survey | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Survey | null>(null)
  const [legacySchema, setLegacy] = useState(isLegacySchema)
  const toast = useToast()
  const cloud = isCloudMode()

  useEffect(() => onSchemaStateChange(setLegacy), [])

  const load = useCallback(async () => {
    try {
      const store = getStore()
      const surveys = await store.listSurveys()
      const counts = await Promise.all(
        surveys.map((s) => store.countResponses(s.id).catch(() => 0)),
      )
      setRows(surveys.map((s, i) => ({ survey: s, count: counts[i] })))
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setRows([])
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // 목록에 머무는 동안 응답 수를 주기적으로 갱신합니다.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, 15000)
    return () => clearInterval(timer)
  }, [load])

  const create = async (templateKey: string) => {
    const survey = newSurveyFromTemplate(templateKey)
    try {
      const result = await getStore().createSurvey(survey)
      if (result.adminToken) setAdminToken(survey.id, result.adminToken)
      setShowNew(false)
      navigate(`/admin/edit/${survey.id}`)
    } catch (e) {
      toast(e instanceof Error ? e.message : '설문을 만들지 못했습니다.')
    }
  }

  /** 문항을 그대로 둔 채 새 설문(새 링크)으로 복제합니다. */
  const duplicate = async (source: Survey) => {
    const now = new Date().toISOString()
    const idMap = new Map<string, string>()
    const questions = source.questions.map((q) => {
      const nextId = shortId(8)
      idMap.set(q.id, nextId)
      return { ...q, id: nextId, options: q.options?.map((o) => ({ ...o })) }
    })
    // 조건부 표시가 가리키는 문항 id 도 새 id 로 옮겨줍니다.
    for (const q of questions) {
      if (q.showIf?.questionId) {
        const mapped = idMap.get(q.showIf.questionId)
        q.showIf = mapped ? { ...q.showIf, questionId: mapped } : undefined
      }
    }

    const copy: Survey = {
      ...source,
      id: shortId(10),
      title: `${source.title} 사본`,
      questions,
      createdAt: now,
      updatedAt: now,
    }

    try {
      const result = await getStore().createSurvey(copy)
      if (result.adminToken) setAdminToken(copy.id, result.adminToken)
      toast('복제했습니다')
      void load()
    } catch (e) {
      toast(e instanceof Error ? e.message : '복제하지 못했습니다.')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await getStore().deleteSurvey(deleteTarget.id)
      toast('삭제했습니다')
      setDeleteTarget(null)
      void load()
    } catch (e) {
      toast(e instanceof Error ? e.message : '삭제하지 못했습니다.')
      setDeleteTarget(null)
    }
  }

  return (
    <div className="app">
      <NavBar
        title={getConfig().clinicName}
        right={
          <button className="btn-plain icon-btn" onClick={() => navigate('/admin/settings')}>
            설정
          </button>
        }
      />

      <div className="container wide">
        <h1 className="large-title">설문조사</h1>
        <p className="subtitle">
          {cloud ? (
            <>
              <span className="live-dot" /> 실시간 수집 중 · 환자가 제출하면 바로 확인됩니다
            </>
          ) : (
            '이 기기에 저장 중 · 여러 기기에서 모으려면 설정에서 서버를 연결하세요'
          )}
        </p>

        <button
          className="btn btn-primary btn-lg btn-block"
          style={{ maxWidth: 340 }}
          onClick={() => setShowNew(true)}
        >
          + 새 설문 만들기
        </button>

        {error && (
          <div className="card card-pad" style={{ marginTop: 16 }}>
            <p className="hint" style={{ color: 'var(--red)', margin: 0, whiteSpace: 'pre-line' }}>
              {error}
            </p>
          </div>
        )}

        {cloud && legacySchema && (
          <div className="notice warn" style={{ marginTop: 16 }}>
            <span>
              서버에 올려둔 SQL 이 예전 버전입니다. 설문은 정상 저장되지만
              <strong> 단계별 진행·임시 저장 설정은 서버에 남지 않습니다.</strong>
            </span>
            <button className="btn btn-small" onClick={() => navigate('/admin/settings')}>
              해결하기
            </button>
          </div>
        )}

        <div className="section-label">내 설문</div>

        {rows === null ? (
          <Loading />
        ) : rows.length === 0 ? (
          <div className="card">
            <div className="empty">
              <div className="empty-emoji">📋</div>
              <p style={{ color: 'var(--label)' }}>아직 만든 설문이 없습니다.</p>
              <p className="hint">위 버튼을 눌러 초진 문진표부터 만들어 보세요.</p>
            </div>
          </div>
        ) : (
          <div className="survey-grid">
            {rows.map(({ survey, count }) => (
              <div key={survey.id} className="survey-card">
                <div
                  className="survey-card-head"
                  onClick={() => navigate(`/admin/responses/${survey.id}`)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="survey-card-title" style={{ flex: 1, minWidth: 0 }}>
                      {survey.title}
                    </span>
                    {survey.published ? (
                      <span className="badge green">모집 중</span>
                    ) : (
                      <span className="badge gray">마감</span>
                    )}
                  </div>
                  <div className="survey-card-meta">
                    {survey.questions.filter((q) => q.type !== 'section').length}문항 · 응답{' '}
                    <strong style={{ color: count > 0 ? 'var(--accent)' : undefined }}>
                      {count}건
                    </strong>
                  </div>
                </div>

                <div className="survey-card-foot">
                  <button
                    className="btn btn-small"
                    onClick={() => navigate(`/admin/responses/${survey.id}`)}
                  >
                    응답 보기
                  </button>
                  <button
                    className="btn btn-small"
                    onClick={() => navigate(`/admin/edit/${survey.id}`)}
                  >
                    편집
                  </button>
                  <button
                    className="btn btn-small btn-primary"
                    onClick={() => setShareTarget(survey)}
                  >
                    링크
                  </button>
                  <span style={{ flex: 1 }} />
                  <button
                    className="icon-btn"
                    title="복제"
                    onClick={() => void duplicate(survey)}
                    aria-label="복제"
                  >
                    ⧉
                  </button>
                  <button
                    className="icon-btn"
                    title="삭제"
                    onClick={() => setDeleteTarget(survey)}
                    aria-label="삭제"
                  >
                    🗑
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Sheet open={showNew} onClose={() => setShowNew(false)} title="어떤 설문을 만들까요?">
        <p className="hint" style={{ marginTop: 0 }}>
          템플릿으로 시작한 뒤 문항을 자유롭게 고칠 수 있습니다. (질문 최대 50개)
        </p>
        <div className="card" style={{ marginTop: 14 }}>
          {TEMPLATES.map((t) => (
            <button key={t.key} className="list-row" onClick={() => void create(t.key)}>
              <span style={{ fontSize: 26 }}>{t.emoji}</span>
              <span className="grow">
                <span className="row-title" style={{ display: 'block' }}>
                  {t.name}
                </span>
                <span className="row-sub" style={{ display: 'block', whiteSpace: 'normal' }}>
                  {t.summary}
                </span>
              </span>
              <span className="chevron">›</span>
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={Boolean(shareTarget)} onClose={() => setShareTarget(null)} title="환자용 링크">
        {shareTarget && <ShareBody survey={shareTarget} />}
      </Sheet>

      <ConfirmSheet
        open={Boolean(deleteTarget)}
        title={`'${deleteTarget?.title ?? ''}' 설문을 삭제할까요?`}
        message="설문과 함께 수집된 응답도 모두 삭제됩니다. 되돌릴 수 없습니다."
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}

export function ShareBody({ survey }: { survey: Survey }) {
  const url = patientUrl(survey.id)
  return (
    <div>
      <p className="hint" style={{ marginTop: 0 }}>
        이 링크를 문자·카카오톡으로 보내거나 태블릿에서 열어 환자에게 보여주세요.
      </p>
      <div style={{ marginTop: 12 }}>
        <LinkBox url={url} />
      </div>
      <div className="divider" />
      <div style={{ textAlign: 'center' }}>
        <img
          className="qr"
          width={168}
          height={168}
          alt="설문 QR 코드"
          src={`https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=0&data=${encodeURIComponent(
            url,
          )}`}
        />
        <p className="hint" style={{ marginTop: 10 }}>
          대기실에 붙여두면 환자가 휴대폰으로 바로 작성할 수 있습니다.
        </p>
      </div>
    </div>
  )
}
