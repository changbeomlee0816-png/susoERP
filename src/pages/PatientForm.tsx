import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { QuestionInput, isAnswered } from '../components/QuestionInput'
import { Loading, NavBar } from '../components/ui'
import { getConfig } from '../lib/config'
import { uuid } from '../lib/id'
import { getStore } from '../store'
import type { Answer, Survey } from '../types'

type Status = 'loading' | 'ready' | 'notfound' | 'error' | 'submitting' | 'done'

export function PatientForm({ surveyId }: { surveyId: string }) {
  const [survey, setSurvey] = useState<Survey | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [errorMessage, setErrorMessage] = useState('')
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [showErrors, setShowErrors] = useState(false)
  const firstInvalidRef = useRef<HTMLDivElement | null>(null)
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

  const questions = survey?.questions ?? []

  const answerable = useMemo(() => questions.filter((q) => q.type !== 'section'), [questions])

  const answeredCount = useMemo(
    () => answerable.filter((q) => isAnswered(q, answers[q.id])).length,
    [answerable, answers],
  )

  const invalidIds = useMemo(() => {
    if (!showErrors) return new Set<string>()
    return new Set(
      questions.filter((q) => q.required && !isAnswered(q, answers[q.id])).map((q) => q.id),
    )
  }, [questions, answers, showErrors])

  const onChange = useCallback((answer: Answer) => {
    setAnswers((prev) => ({ ...prev, [answer.questionId]: answer }))
  }, [])

  const submit = async () => {
    const missing = questions.filter((q) => q.required && !isAnswered(q, answers[q.id]))
    if (missing.length > 0) {
      setShowErrors(true)
      requestAnimationFrame(() => {
        const el = document.getElementById(`q-${missing[0].id}`)
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      })
      return
    }

    setStatus('submitting')
    try {
      await getStore().submitResponse({
        id: uuid(),
        surveyId,
        answers: answerable
          .map((q) => answers[q.id])
          .filter((a): a is Answer => Boolean(a) && isAnswered(questions.find((q) => q.id === a.questionId)!, a)),
        createdAt: new Date().toISOString(),
        meta: { ua: navigator.userAgent.slice(0, 180) },
      })
      setStatus('done')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : String(e))
      setStatus('ready')
      setShowErrors(false)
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

  const progress = answerable.length ? Math.round((answeredCount / answerable.length) * 100) : 0

  return (
    <div className="app">
      <NavBar title={clinicName} />
      <div className="progress">
        <div className="progress-bar" style={{ width: `${progress}%` }} />
      </div>

      <div className="container narrow">
        <h1 className="large-title">{survey?.title}</h1>
        {survey?.description && <p className="subtitle">{survey.description}</p>}

        <div className="card">
          {questions.map((q) =>
            q.type === 'section' ? (
              <div key={q.id} id={`q-${q.id}`}>
                <div
                  style={{
                    padding: '20px 18px 6px',
                    borderTop: '0.5px solid var(--separator)',
                  }}
                >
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
              <div key={q.id} id={`q-${q.id}`} ref={undefined}>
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

        <div style={{ marginTop: 22 }} ref={firstInvalidRef}>
          <button
            className="btn btn-primary btn-lg btn-block"
            onClick={submit}
            disabled={status === 'submitting'}
          >
            {status === 'submitting' ? '제출 중…' : '제출하기'}
          </button>
          <p className="hint" style={{ textAlign: 'center', marginTop: 12 }}>
            작성해 주신 내용은 진료 목적으로만 사용됩니다.
          </p>
        </div>
      </div>
    </div>
  )
}
