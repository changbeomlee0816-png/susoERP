import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ConfirmSheet,
  Loading,
  NavBar,
  Segmented,
  Sheet,
  useCopy,
  useIsDesktop,
  useToast,
} from '../components/ui'
import {
  formatAnswer,
  formatDateTime,
  labelOf,
  toChartText,
  toCsv,
  type ChartFormat,
} from '../lib/chartText'
import { getConfig } from '../lib/config'
import { playChime, setTitleBadge } from '../lib/notify'
import { getReadIds, markAllRead, markRead } from '../lib/readState'
import { getStore } from '../store'
import type { Survey, SurveyResponse } from '../types'
import { ShareBody } from './AdminHome'

const POLL_MS = 5000

type RangeKey = 'today' | 'week' | 'all'

const RANGE_OPTIONS: { value: RangeKey; label: string }[] = [
  { value: 'today', label: '오늘' },
  { value: 'week', label: '7일' },
  { value: 'all', label: '전체' },
]

function withinRange(iso: string, range: RangeKey): boolean {
  if (range === 'all') return true
  const created = new Date(iso)
  const now = new Date()
  if (range === 'today') return created.toDateString() === now.toDateString()
  return now.getTime() - created.getTime() <= 7 * 24 * 60 * 60 * 1000
}

/** 이름·자유입력 등 모든 답 안에서 검색합니다. */
function matchesQuery(survey: Survey, response: SurveyResponse, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const byId = new Map(response.answers.map((a) => [a.questionId, a]))
  return survey.questions.some((question) => {
    const text = formatAnswer(question, byId.get(question.id))
    return text.toLowerCase().includes(q) || question.title.toLowerCase().includes(q)
  })
}

const FORMAT_OPTIONS: { value: ChartFormat; label: string }[] = [
  { value: 'detail', label: '상세' },
  { value: 'oneline', label: '한 줄' },
  { value: 'soap', label: 'SOAP' },
]

export function Responses({
  surveyId,
  navigate,
}: {
  surveyId: string
  navigate: (to: string) => void
}) {
  const [survey, setSurvey] = useState<Survey | null>(null)
  const [responses, setResponses] = useState<SurveyResponse[] | null>(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<'list' | 'summary'>('list')
  const [format, setFormat] = useState<ChartFormat>('detail')
  const [openId, setOpenId] = useState<string | null>(null)
  const [share, setShare] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<SurveyResponse | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [newIds, setNewIds] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState('')
  const [range, setRange] = useState<RangeKey>('all')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [readIds, setReadIds] = useState<Set<string>>(() => getReadIds(surveyId))
  const desktop = useIsDesktop()
  const seenRef = useRef<Set<string>>(new Set())
  const firstLoadRef = useRef(true)
  const loadedRef = useRef(false)
  const copy = useCopy()
  const toast = useToast()

  const load = useCallback(
    async (silent = false) => {
      try {
        const store = getStore()
        const [list, all] = await Promise.all([store.listSurveys(), store.listResponses(surveyId)])
        const found = list.find((s) => s.id === surveyId) || null
        setSurvey(found)

        const incoming = all.filter((r) => !seenRef.current.has(r.id)).map((r) => r.id)
        if (!firstLoadRef.current && incoming.length > 0) {
          setNewIds(new Set(incoming))
          playChime()
          setTimeout(() => setNewIds(new Set()), 4000)
        }
        all.forEach((r) => seenRef.current.add(r.id))
        firstLoadRef.current = false

        setResponses(all)
        loadedRef.current = true
        setError('')
      } catch (e) {
        if (!silent) setError(e instanceof Error ? e.message : String(e))
        if (!loadedRef.current) setResponses([])
      }
    },
    [surveyId],
  )

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    if (!responses || !survey) return responses ?? []
    return responses.filter(
      (r) =>
        withinRange(r.createdAt, range) &&
        matchesQuery(survey, r, query) &&
        (!unreadOnly || !readIds.has(r.id)),
    )
  }, [responses, survey, range, query, unreadOnly, readIds])

  const unread = useMemo(
    () => (responses ?? []).filter((r) => !readIds.has(r.id)).length,
    [responses, readIds],
  )

  // 안 읽은 응답 수를 탭 제목에 표시합니다.
  useEffect(() => {
    const base = survey?.title ? `${survey.title} · 강동유외과 설문조사` : '강동유외과 설문조사'
    setTitleBadge(unread, base)
    return () => setTitleBadge(0, '강동유외과 설문조사')
  }, [unread, survey?.title])

  const openResponse = useCallback(
    (id: string) => {
      setSelectedId(id)
      markRead(surveyId, id)
      setReadIds((prev) => (prev.has(id) ? prev : new Set(prev).add(id)))
    },
    [surveyId],
  )

  // 넓은 화면에서는 항상 오른쪽에 한 건이 열려 있게 합니다.
  useEffect(() => {
    if (!desktop || filtered.length === 0) return
    if (!selectedId || !filtered.some((r) => r.id === selectedId)) {
      openResponse(filtered[0].id)
    }
  }, [desktop, filtered, selectedId, openResponse])

  // 새 응답 자동 반영
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load(true)
    }, POLL_MS)
    const onFocus = () => void load(true)
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [load])

  const copyAll = async () => {
    if (!survey || !filtered.length) return
    const text = filtered
      .map((r) => toChartText(survey, r, format))
      .join('\n\n────────────────────\n\n')
    await copy(text, `응답 ${filtered.length}건을 복사했습니다`)
  }

  const downloadCsv = () => {
    if (!survey || !filtered.length) return
    const blob = new Blob([toCsv(survey, filtered)], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${survey.title}_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast('CSV 파일을 내려받았습니다')
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    try {
      await getStore().deleteResponse(surveyId, deleteTarget.id)
      setResponses((prev) => (prev || []).filter((r) => r.id !== deleteTarget.id))
      toast('응답을 삭제했습니다')
    } catch (e) {
      toast(e instanceof Error ? e.message : '삭제하지 못했습니다.')
    } finally {
      setDeleteTarget(null)
    }
  }

  if (!survey && responses === null) {
    return (
      <div className="app">
        <NavBar title="응답" />
        <Loading />
      </div>
    )
  }

  return (
    <div className="app">
      <NavBar
        title={survey?.title || '응답'}
        left={
          <button className="btn-plain icon-btn" onClick={() => navigate('/')}>
            ‹ 목록
          </button>
        }
        right={
          <>
            <button className="btn-plain icon-btn" onClick={() => setShare(true)}>
              🔗
            </button>
            <button
              className="btn-plain icon-btn"
              onClick={() => navigate(`/admin/edit/${surveyId}`)}
            >
              편집
            </button>
          </>
        }
      />

      <div className="container wide">
        <div className="screen-area">
        {error && (
          <div className="card card-pad" style={{ marginBottom: 14 }}>
            <p className="hint" style={{ color: 'var(--red)', margin: 0 }}>
              {error}
            </p>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <div style={{ flex: 1 }}>
            <div className="large-title" style={{ margin: 0, fontSize: 30 }}>
              {responses?.length ?? 0}
              <span style={{ fontSize: 17, fontWeight: 500, marginLeft: 6 }}>건</span>
              {unread > 0 && (
                <span className="badge blue" style={{ marginLeft: 10, verticalAlign: 'middle' }}>
                  안 읽음 {unread}
                </span>
              )}
            </div>
            <p className="hint" style={{ margin: 0 }}>
              <span className="live-dot" /> 새 응답이 오면 자동으로 표시됩니다
            </p>
          </div>
          {unread > 0 && (
            <button
              className="btn btn-small"
              onClick={() => {
                markAllRead(surveyId, (responses ?? []).map((r) => r.id))
                setReadIds(getReadIds(surveyId))
              }}
            >
              모두 읽음
            </button>
          )}
        </div>

        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'list', label: '응답 목록' },
            { value: 'summary', label: '요약 통계' },
          ]}
        />

        {tab === 'list' ? (
          <>
            <div style={{ margin: '16px 0 12px' }}>
              <div className="filter-bar">
                <input
                  className="input search-input"
                  type="search"
                  placeholder="이름·증상·약 이름으로 검색"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <Segmented value={range} onChange={setRange} options={RANGE_OPTIONS} />
                <button
                  className={`btn btn-small${unreadOnly ? ' btn-primary' : ''}`}
                  onClick={() => setUnreadOnly((v) => !v)}
                >
                  안 읽은 것만
                </button>
              </div>

              <div className="section-label" style={{ margin: '16px 4px 6px' }}>
                차트 붙여넣기 형식
              </div>
              <Segmented value={format} onChange={setFormat} options={FORMAT_OPTIONS} />
              <div className="btn-row" style={{ marginTop: 10 }}>
                <button
                  className="btn btn-small"
                  onClick={() => void copyAll()}
                  disabled={!filtered.length}
                >
                  {query || range !== 'all' || unreadOnly
                    ? `보이는 ${filtered.length}건 복사`
                    : '전체 복사'}
                </button>
                <button className="btn btn-small" onClick={downloadCsv} disabled={!filtered.length}>
                  CSV 저장
                </button>
                <button
                  className="btn btn-small"
                  onClick={() => window.print()}
                  disabled={!filtered.length}
                >
                  인쇄 · PDF
                </button>
              </div>
            </div>

            {responses === null ? (
              <Loading />
            ) : responses.length === 0 ? (
              <div className="card">
                <div className="empty">
                  <div className="empty-emoji">🕓</div>
                  <p style={{ color: 'var(--label)' }}>아직 응답이 없습니다.</p>
                  <p className="hint">🔗 버튼으로 링크를 복사해 환자에게 보내보세요.</p>
                </div>
              </div>
            ) : filtered.length === 0 ? (
              <div className="card">
                <div className="empty">
                  <div className="empty-emoji">🔍</div>
                  <p style={{ color: 'var(--label)' }}>조건에 맞는 응답이 없습니다.</p>
                  <p className="hint">검색어나 기간을 바꿔보세요.</p>
                </div>
              </div>
            ) : desktop ? (
              <div className="split">
                <div className="card pane no-print">
                  {filtered.map((r) => (
                    <button
                      key={r.id}
                      className={`pick-row${selectedId === r.id ? ' on' : ''}`}
                      onClick={() => openResponse(r.id)}
                    >
                      {!readIds.has(r.id) && <span className="unread-dot" aria-label="안 읽음" />}
                      <span className="grow" style={{ flex: 1, minWidth: 0 }}>
                        <span className="row-title" style={{ display: 'block' }}>
                          {primaryLine(survey!, r)}
                        </span>
                        <span className="row-sub" style={{ display: 'block' }}>
                          {formatDateTime(r.createdAt)}
                        </span>
                      </span>
                      {newIds.has(r.id) && <span className="badge green">NEW</span>}
                    </button>
                  ))}
                </div>

                <div className="pane">
                  {(() => {
                    const selected = filtered.find((r) => r.id === selectedId)
                    if (!selected) {
                      return (
                        <div className="card">
                          <div className="empty">
                            <p className="hint" style={{ margin: 0 }}>
                              왼쪽에서 응답을 선택하세요.
                            </p>
                          </div>
                        </div>
                      )
                    }
                    return (
                      <DetailPane
                        survey={survey!}
                        response={selected}
                        format={format}
                        onDelete={() => setDeleteTarget(selected)}
                      />
                    )
                  })()}
                </div>
              </div>
            ) : (
              filtered.map((r) => (
                <ResponseCard
                  key={r.id}
                  survey={survey!}
                  response={r}
                  format={format}
                  open={openId === r.id}
                  isNew={newIds.has(r.id)}
                  unread={!readIds.has(r.id)}
                  onToggle={() => {
                    const next = openId === r.id ? null : r.id
                    setOpenId(next)
                    if (next) openResponse(r.id)
                  }}
                  onDelete={() => setDeleteTarget(r)}
                />
              ))
            )}
          </>
        ) : (
          <Summary survey={survey} responses={filtered} />
        )}
        </div>

        {/* 인쇄할 때만 나오는 부분: 지금 화면에 걸러진 응답 전체 */}
        {survey && (
          <div className="print-only">
            <h1 style={{ fontSize: 18, margin: '0 0 4px' }}>{survey.title}</h1>
            <p style={{ fontSize: 12, color: '#555', margin: '0 0 14px' }}>
              {getConfig().clinicName} · 출력 {formatDateTime(new Date().toISOString())} · 총{' '}
              {filtered.length}건
            </p>
            {filtered.map((r) => (
              <div className="print-item" key={r.id}>
                <pre className="chart-box">{toChartText(survey, r, format)}</pre>
                <SignatureBlock survey={survey} response={r} />
              </div>
            ))}
          </div>
        )}
      </div>

      <Sheet open={share} onClose={() => setShare(false)} title="환자용 링크">
        {survey && <ShareBody survey={survey} />}
      </Sheet>

      <ConfirmSheet
        open={Boolean(deleteTarget)}
        title="이 응답을 삭제할까요?"
        message="삭제하면 되돌릴 수 없습니다."
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}

function primaryLine(survey: Survey, response: SurveyResponse): string {
  const byId = new Map(response.answers.map((a) => [a.questionId, a]))
  for (const q of survey.questions) {
    if (q.type === 'section') continue
    const label = labelOf(q)
    if (/성명|성함|이름/.test(label) || /성명|성함|이름/.test(q.title)) {
      const text = formatAnswer(q, byId.get(q.id))
      if (text) return text
    }
  }
  return '무기명 응답'
}

/** 서명 문항의 이미지들 */
function signatureImages(
  survey: Survey,
  response: SurveyResponse,
): { id: string; label: string; src: string }[] {
  const byId = new Map(response.answers.map((a) => [a.questionId, a]))
  return survey.questions
    .filter((q) => q.type === 'signature')
    .map((q) => ({ q, value: byId.get(q.id)?.value }))
    .filter((x): x is { q: (typeof survey.questions)[number]; value: string } =>
      typeof x.value === 'string' && x.value.startsWith('data:image'),
    )
    .map(({ q, value }) => ({ id: q.id, label: labelOf(q), src: value }))
}

function SignatureBlock({ survey, response }: { survey: Survey; response: SurveyResponse }) {
  const images = signatureImages(survey, response)
  if (images.length === 0) return null
  return (
    <div style={{ marginTop: 12 }}>
      {images.map((img) => (
        <div key={img.id}>
          <div className="section-label" style={{ margin: '0 0 6px' }}>
            {img.label}
          </div>
          <img className="sign-image" src={img.src} alt={`${img.label} 이미지`} />
        </div>
      ))}
    </div>
  )
}

/** 넓은 화면에서 오른쪽에 고정되는 상세 패널 */
function DetailPane({
  survey,
  response,
  format,
  onDelete,
}: {
  survey: Survey
  response: SurveyResponse
  format: ChartFormat
  onDelete: () => void
}) {
  const copy = useCopy()
  const [copied, setCopied] = useState(false)
  const text = useMemo(() => toChartText(survey, response, format), [survey, response, format])

  const onCopy = async () => {
    const ok = await copy(text, '차트에 붙여넣을 내용을 복사했습니다')
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    }
  }

  return (
    <div className="card card-pad">
      <div className="pane-title">
        <h2>{primaryLine(survey, response)}</h2>
        <button
          className={`btn btn-small ${copied ? 'btn-success' : 'btn-primary'}`}
          onClick={onCopy}
        >
          {copied ? '복사됨' : '차트 복사'}
        </button>
      </div>
      <p className="hint" style={{ margin: '0 0 12px' }}>
        {formatDateTime(response.createdAt)} 제출
      </p>
      <pre className="chart-box" style={{ maxHeight: 'calc(100dvh - 320px)' }}>
        {text}
      </pre>
      <SignatureBlock survey={survey} response={response} />
      <div className="btn-row no-print" style={{ marginTop: 12 }}>
        <button className="btn btn-small" onClick={onCopy}>
          복사
        </button>
        <span style={{ flex: 1 }} />
        <button className="btn btn-small btn-danger" onClick={onDelete}>
          응답 삭제
        </button>
      </div>
    </div>
  )
}

function ResponseCard({
  survey,
  response,
  format,
  open,
  isNew,
  unread,
  onToggle,
  onDelete,
}: {
  survey: Survey
  response: SurveyResponse
  format: ChartFormat
  open: boolean
  isNew: boolean
  unread: boolean
  onToggle: () => void
  onDelete: () => void
}) {
  const copy = useCopy()
  const [copied, setCopied] = useState(false)
  const text = useMemo(
    () => toChartText(survey, response, format),
    [survey, response, format],
  )

  const onCopy = async () => {
    const ok = await copy(text, '차트에 붙여넣을 내용을 복사했습니다')
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    }
  }

  return (
    <div className={`resp-card${isNew ? ' new-flash' : ''}`}>
      <div className="resp-head">
        {unread && <span className="unread-dot" aria-label="안 읽음" />}
        <div className="grow" style={{ flex: 1, minWidth: 0 }} onClick={onToggle}>
          <div className="resp-name">
            {primaryLine(survey, response)}
            {isNew && (
              <span className="badge green" style={{ marginLeft: 8 }}>
                NEW
              </span>
            )}
          </div>
          <div className="resp-meta">{formatDateTime(response.createdAt)}</div>
        </div>
        <button
          className={`btn btn-small ${copied ? 'btn-success' : 'btn-primary'}`}
          onClick={onCopy}
        >
          {copied ? '복사됨' : '차트 복사'}
        </button>
        <button className="icon-btn" onClick={onToggle} aria-label="펼치기">
          {open ? '⌄' : '›'}
        </button>
      </div>

      {open && (
        <div style={{ padding: '0 16px 16px' }}>
          <pre className="chart-box">{text}</pre>
          <SignatureBlock survey={survey} response={response} />
          <div className="btn-row" style={{ marginTop: 10 }}>
            <button className="btn btn-small" onClick={onCopy}>
              복사
            </button>
            <span style={{ flex: 1 }} />
            <button className="btn btn-small btn-danger" onClick={onDelete}>
              응답 삭제
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function Summary({ survey, responses }: { survey: Survey | null; responses: SurveyResponse[] }) {
  if (!survey) return null

  const questions = survey.questions.filter((q) => q.type !== 'section')
  const total = responses.length

  const today = responses.filter(
    (r) => new Date(r.createdAt).toDateString() === new Date().toDateString(),
  ).length

  return (
    <div style={{ marginTop: 16 }}>
      <div className="stat-grid">
        <div className="stat">
          <div className="stat-num">{total}</div>
          <div className="stat-label">전체 응답</div>
        </div>
        <div className="stat">
          <div className="stat-num">{today}</div>
          <div className="stat-label">오늘 응답</div>
        </div>
        <div className="stat">
          <div className="stat-num">{questions.length}</div>
          <div className="stat-label">문항 수</div>
        </div>
      </div>

      {total === 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="empty">
            <p className="hint" style={{ margin: 0 }}>
              응답이 쌓이면 문항별 통계가 여기에 표시됩니다.
            </p>
          </div>
        </div>
      )}

      {questions.map((q) => {
        const answers = responses.map((r) => r.answers.find((a) => a.questionId === q.id))

        if (q.type === 'radio' || q.type === 'checkbox' || q.type === 'select') {
          const counts = new Map<string, number>()
          for (const a of answers) {
            if (!a) continue
            const ids = Array.isArray(a.value)
              ? a.value
              : typeof a.value === 'string' && a.value
                ? [a.value]
                : []
            for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1)
          }
          const max = Math.max(1, ...counts.values())
          return (
            <div className="card card-pad" key={q.id} style={{ marginTop: 14 }}>
              <div className="field-label" style={{ marginBottom: 12 }}>
                {q.title}
              </div>
              {(q.options || []).map((o) => {
                const n = counts.get(o.id) || 0
                return (
                  <div className="bar-row" key={o.id}>
                    <div className="bar-head">
                      <span>{o.label}</span>
                      <span style={{ color: 'var(--label-secondary)' }}>
                        {n}건 {total ? `(${Math.round((n / total) * 100)}%)` : ''}
                      </span>
                    </div>
                    <div className="bar-track">
                      <div className="bar-fill" style={{ width: `${(n / max) * 100}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          )
        }

        if (q.type === 'scale' || q.type === 'rating' || q.type === 'number') {
          const nums = answers
            .map((a) => (typeof a?.value === 'number' ? a.value : null))
            .filter((n): n is number => n !== null)
          if (nums.length === 0) return null
          const avg = nums.reduce((s, n) => s + n, 0) / nums.length
          return (
            <div className="card card-pad" key={q.id} style={{ marginTop: 14 }}>
              <div className="field-label" style={{ marginBottom: 4 }}>
                {q.title}
              </div>
              <div className="stat-num" style={{ color: 'var(--accent)' }}>
                평균 {avg.toFixed(1)}
              </div>
              <p className="hint" style={{ margin: 0 }}>
                응답 {nums.length}건 · 최소 {Math.min(...nums)} · 최대 {Math.max(...nums)}
              </p>
            </div>
          )
        }

        if (q.type === 'long_text' || q.type === 'short_text') {
          const texts = answers
            .map((a) => (typeof a?.value === 'string' ? a.value.trim() : ''))
            .filter(Boolean)
            .slice(0, 8)
          if (texts.length === 0) return null
          return (
            <div className="card card-pad" key={q.id} style={{ marginTop: 14 }}>
              <div className="field-label" style={{ marginBottom: 8 }}>
                {q.title}
              </div>
              {texts.map((t, i) => (
                <p key={i} className="hint" style={{ margin: '0 0 6px' }}>
                  · {t}
                </p>
              ))}
            </div>
          )
        }

        return null
      })}
    </div>
  )
}
