import { useCallback, useEffect, useMemo, useState } from 'react'
import { QuestionInput, isAnswered } from '../components/QuestionInput'
import { Loading, NavBar } from '../components/ui'
import { getConfig } from '../lib/config'
import { isVisible } from '../lib/conditions'
import { clearDraft, loadDraft, saveDraft } from '../lib/draft'
import { uuid } from '../lib/id'
import { getStore } from '../store'
import type { Answer, Question, Survey } from '../types'

type Status = 'loading' | 'ready' | 'notfound' | 'error' | 'submitting' | 'done'

interface Page {
  section: Question | null
  questions: Question[]
}

/** 구분(section) 마다 화면을 나눕니다. */
function paginate(questions: Question[], stepMode: boolean): Page[] {
  if (!stepMode) return [{ section: null, questions }]

  const pages: Page[] = []
  let current: Page | null = null

  for (const q of questions) {
    if (q.type === 'section') {
      current = { section: q, questions: [] }
      pages.push(current)
      continue
    }
    if (!current) {
      current = { section: null, questions: [] }
      pages.push(current)
    }
    current.questions.push(q)
  }

  return pages.filter((p) => p.questions.length > 0)
}

export function PatientForm({ surveyId }: { surveyId: string }) {
  const [survey, setSurvey] = useState<Survey | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [errorMessage, setErrorMessage] = useState('')
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [showErrors, setShowErrors] = useState(false)
  const [pageIndex, setPageIndex] = useState(0)
  const [restored, setRestored] = useState(false)
  const clinicName = getConfig().clinicName

  useEffect(() => {
    let alive = true
    getStore()
      .getPublicSurvey(surveyId)
      .then((found) => {
        if (!alive) return
        if (!found) {
          setStatus('notfound')
          return
        }
        setSurvey(found)
        if (found.settings?.autosaveDraft !== false) {
          const draft = loadDraft(surveyId)
          if (draft && Object.keys(draft).length > 0) {
            setAnswers(draft)
            setRestored(true)
          }
        }
        setStatus('ready')
      })
      .catch((e: unknown) => {
        if (!alive) return
        setErrorMessage(e instanceof Error ? e.message : String(e))
        setStatus('error')
      })
    return () => {
      alive = false
    }
  }, [surveyId])

  const questions = useMemo(() => survey?.questions ?? [], [survey])

  /** 조건에 맞아 지금 화면에 보여야 하는 문항 */
  const visible = useMemo(
    () => questions.filter((q) => isVisible(q, answers)),
    [questions, answers],
  )

  const stepMode = survey?.settings?.pageMode === 'steps'
  const pages = useMemo(() => paginate(visible, stepMode), [visible, stepMode])
  const page = pages[Math.min(pageIndex, Math.max(0, pages.length - 1))]

  const answerable = useMemo(() => visible.filter((q) => q.type !== 'section'), [visible])

  const answeredCount = useMemo(
    () => answerable.filter((q) => isAnswered(q, answers[q.id])).length,
    [answerable, answers],
  )

  // 작성 중인 내용을 이 기기에 임시 저장합니다.
  useEffect(() => {
    if (status !== 'ready' || !survey) return
    if (survey.settings?.autosaveDraft === false) return
    if (Object.keys(answers).length === 0) return
    const t = setTimeout(() => saveDraft(surveyId, answers), 500)
    return () => clearTimeout(t)
  }, [answers, status, survey, surveyId])

  const invalidIds = useMemo(() => {
    if (!showErrors) return new Set<string>()
    const scope = stepMode && page ? page.questions : visible
    return new Set(
      scope.filter((q) => q.required && !isAnswered(q, answers[q.id])).map((q) => q.id),
    )
  }, [showErrors, stepMode, page, visible, answers])

  const onChange = useCallback((answer: Answer) => {
    setAnswers((prev) => ({ ...prev, [answer.questionId]: answer }))
    setRestored(false)
  }, [])

  const scrollToFirstMissing = (list: Question[]) => {
    requestAnimationFrame(() => {
      const el = document.getElementById(`q-${list[0].id}`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  const goNext = () => {
    const missing = (page?.questions ?? []).filter(
      (q) => q.required && !isAnswered(q, answers[q.id]),
    )
    if (missing.length > 0) {
      setShowErrors(true)
      scrollToFirstMissing(missing)
      return
    }
    setShowErrors(false)
    setPageIndex((i) => Math.min(i + 1, pages.length - 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const goPrev = () => {
    setShowErrors(false)
    setPageIndex((i) => Math.max(0, i - 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const submit = async () => {
    const missing = visible.filter((q) => q.required && !isAnswered(q, answers[q.id]))
    if (missing.length > 0) {
      setShowErrors(true)
      // 단계 진행 중이라면 빠진 문항이 있는 단계로 이동합니다.
      const targetPage = pages.findIndex((p) => p.questions.some((q) => q.id === missing[0].id))
      if (stepMode && targetPage >= 0 && targetPage !== pageIndex) setPageIndex(targetPage)
      scrollToFirstMissing(missing)
      return
    }

    setStatus('submitting')
    try {
      // 조건 때문에 숨겨진 문항의 답은 보내지 않습니다.
      const payload = answerable
        .map((q) => ({ q, a: answers[q.id] }))
        .filter(({ q, a }) => a && isAnswered(q, a))
        .map(({ a }) => a as Answer)

      await getStore().submitResponse({
        id: uuid(),
        surveyId,
        answers: payload,
        createdAt: new Date().toISOString(),
        meta: { ua: navigator.userAgent.slice(0, 180) },
      })
      clearDraft(surveyId)
      setStatus('done')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : String(e))
      setStatus('ready')
      alert(`제출에 실패했습니다.\n${e instanceof Error ? e.message : ''}`)
    }
  }

  if (status === 'loading') {
    return (
      <div className="center-screen">
        <Loading text="설문을 불러오는 중" />
      </div>
    )
  }

  if (status === 'notfound') {
    return (
      <div className="center-screen">
        <div className="empty">
          <div className="empty-emoji">🔍</div>
          <p style={{ fontSize: 17, color: 'var(--label)' }}>설문을 찾을 수 없습니다.</p>
          <p className="hint">링크가 만료되었거나 마감된 설문입니다. 접수창구에 문의해 주세요.</p>
        </div>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="center-screen">
        <div className="empty">
          <div className="empty-emoji">⚠️</div>
          <p style={{ fontSize: 17, color: 'var(--label)' }}>설문을 불러오지 못했습니다.</p>
          <p className="hint">{errorMessage}</p>
        </div>
      </div>
    )
  }

  if (status === 'done') {
    return (
      <div className="app">
        <NavBar title={clinicName} />
        <div className="container narrow">
          <div className="card card-pad" style={{ textAlign: 'center', padding: '44px 24px' }}>
            <div className="thanks-check">✓</div>
            <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.6px', margin: '0 0 8px' }}>
              제출이 완료되었습니다
            </h1>
            <p className="hint" style={{ fontSize: 15 }}>
              {survey?.thanksMessage || '작성해 주셔서 감사합니다.'}
            </p>
          </div>
        </div>
      </div>
    )
  }

  const progress = stepMode
    ? Math.round(((pageIndex + 1) / Math.max(1, pages.length)) * 100)
    : answerable.length
      ? Math.round((answeredCount / answerable.length) * 100)
      : 0

  const isLastPage = !stepMode || pageIndex >= pages.length - 1
  const rendered = stepMode ? (page?.questions ?? []) : visible

  return (
    <div className="app">
      <NavBar title={clinicName} />
      <div className="progress">
        <div className="progress-bar" style={{ width: `${progress}%` }} />
      </div>

      <div className="container narrow">
        {(!stepMode || pageIndex === 0) && (
          <>
            <h1 className="large-title">{survey?.title}</h1>
            {survey?.description && <p className="subtitle">{survey.description}</p>}
          </>
        )}

        {stepMode && (
          <p className="step-label">
            {pageIndex + 1} / {pages.length} 단계
            {page?.section ? ` · ${page.section.title}` : ''}
          </p>
        )}

        {restored && (
          <div className="notice">
            <span>작성하시던 내용을 이어서 불러왔습니다.</span>
            <button
              className="btn-plain"
              onClick={() => {
                setAnswers({})
                clearDraft(surveyId)
                setRestored(false)
              }}
            >
              새로 작성
            </button>
          </div>
        )}

        {stepMode && page?.section?.description && (
          <p className="hint" style={{ margin: '0 0 12px' }}>
            {page.section.description}
          </p>
        )}

        <div className="card">
          {rendered.map((q) =>
            q.type === 'section' ? (
              <div key={q.id} id={`q-${q.id}`}>
                <div style={{ padding: '20px 18px 6px', borderTop: '0.5px solid var(--separator)' }}>
                  <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: '-0.3px' }}>
                    {q.title}
                  </div>
                  {q.description && (
                    <p className="hint" style={{ margin: '4px 0 0' }}>
                      {q.description}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div key={q.id} id={`q-${q.id}`}>
                <QuestionInput
                  question={q}
                  answer={answers[q.id]}
                  onChange={onChange}
                  invalid={invalidIds.has(q.id)}
                />
              </div>
            ),
          )}
        </div>

        <div style={{ marginTop: 22 }}>
          {stepMode ? (
            <div className="btn-row">
              {pageIndex > 0 && (
                <button className="btn btn-lg" style={{ flex: 1 }} onClick={goPrev}>
                  이전
                </button>
              )}
              {isLastPage ? (
                <button
                  className="btn btn-primary btn-lg"
                  style={{ flex: 2 }}
                  onClick={submit}
                  disabled={status === 'submitting'}
                >
                  {status === 'submitting' ? '제출 중…' : '제출하기'}
                </button>
              ) : (
                <button className="btn btn-primary btn-lg" style={{ flex: 2 }} onClick={goNext}>
                  다음
                </button>
              )}
            </div>
          ) : (
            <button
              className="btn btn-primary btn-lg btn-block"
              onClick={submit}
              disabled={status === 'submitting'}
            >
              {status === 'submitting' ? '제출 중…' : '제출하기'}
            </button>
          )}
          <p className="hint" style={{ textAlign: 'center', marginTop: 12 }}>
            작성해 주신 내용은 진료 목적으로만 사용됩니다.
          </p>
        </div>
      </div>
    </div>
  )
}
