import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { QuestionInput } from '../components/QuestionInput'
import {
  ConfirmSheet,
  Loading,
  NavBar,
  Segmented,
  Sheet,
  Switch,
  useMediaQuery,
  useToast,
} from '../components/ui'
import { shortId } from '../lib/id'
import { getStore } from '../store'
import { conditionSources, describeCondition, isVisible } from '../lib/conditions'
import {
  MAX_QUESTIONS,
  type Answer,
  type Condition,
  type ConditionOperator,
  type Question,
  type QuestionType,
  type Survey,
} from '../types'
import { ShareBody } from './AdminHome'

const TYPE_LABELS: Record<QuestionType, string> = {
  section: '구분 / 안내문',
  short_text: '단답형',
  long_text: '장문형',
  number: '숫자',
  radio: '객관식 (하나)',
  checkbox: '객관식 (여러 개)',
  select: '드롭다운',
  yesno: '예 / 아니오',
  scale: '숫자 척도 (NRS)',
  rating: '별점 (5점)',
  date: '날짜',
  time: '시각',
  phone: '전화번호',
  bmi: '키·몸무게 (BMI 자동)',
  signature: '서명',
  consent: '동의 체크',
}

const HAS_OPTIONS: QuestionType[] = ['radio', 'checkbox', 'select']

const OPERATOR_LABELS: Record<ConditionOperator, string> = {
  equals: '이(가) 다음과 같을 때',
  not_equals: '이(가) 다음이 아닐 때',
  includes: '에서 다음을 고를 때',
  answered: '에 답했을 때',
  gte: '이(가) 다음 값 이상일 때',
  lte: '이(가) 다음 값 이하일 때',
}

export function SurveyEditor({
  surveyId,
  navigate,
}: {
  surveyId: string
  navigate: (to: string) => void
}) {
  const [survey, setSurvey] = useState<Survey | null>(null)
  const [loadError, setLoadError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [preview, setPreview] = useState(false)
  const [share, setShare] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, Answer>>({})
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const toast = useToast()
  const savedRef = useRef<string>('')
  // 넓은 화면에서는 오른쪽에 환자 화면을 계속 띄워 둡니다.
  const sidePreview = useMediaQuery('(min-width: 1100px)')

  useEffect(() => {
    let alive = true
    getStore()
      .listSurveys()
      .then((list) => {
        if (!alive) return
        const found = list.find((s) => s.id === surveyId)
        if (!found) {
          setLoadError('설문을 찾을 수 없습니다. 이 기기에 관리자 키가 없을 수 있습니다.')
          return
        }
        setSurvey(found)
        savedRef.current = JSON.stringify(found)
      })
      .catch((e: unknown) => {
        if (alive) setLoadError(e instanceof Error ? e.message : String(e))
      })
    return () => {
      alive = false
    }
  }, [surveyId])

  const update = useCallback((mutate: (draft: Survey) => Survey) => {
    setSurvey((prev) => {
      if (!prev) return prev
      const next = mutate(prev)
      setDirty(JSON.stringify(next) !== savedRef.current)
      return next
    })
  }, [])

  const questionCount = survey?.questions.length ?? 0
  const atLimit = questionCount >= MAX_QUESTIONS

  const save = async () => {
    if (!survey) return
    setSaving(true)
    try {
      const next = { ...survey, updatedAt: new Date().toISOString() }
      await getStore().updateSurvey(next)
      savedRef.current = JSON.stringify(next)
      setSurvey(next)
      setDirty(false)
      toast('저장했습니다')
    } catch (e) {
      toast(e instanceof Error ? e.message : '저장하지 못했습니다.')
    } finally {
      setSaving(false)
    }
  }

  // 편집 중 자동 저장 (1.2초 디바운스)
  useEffect(() => {
    if (!dirty || !survey || saving) return
    const t = setTimeout(() => void save(), 1200)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, survey])

  const addQuestion = (type: QuestionType) => {
    if (atLimit) {
      toast(`질문은 최대 ${MAX_QUESTIONS}개까지 만들 수 있습니다.`)
      return
    }
    const q: Question = {
      id: shortId(8),
      type,
      title: type === 'section' ? '새 구분' : '새 질문',
      ...(HAS_OPTIONS.includes(type)
        ? {
            options: [
              { id: shortId(6), label: '선택 1' },
              { id: shortId(6), label: '선택 2' },
            ],
          }
        : {}),
      ...(type === 'scale' ? { min: 0, max: 10, step: 1, minLabel: '없음', maxLabel: '심함' } : {}),
    }
    update((s) => ({ ...s, questions: [...s.questions, q] }))
    setOpenId(q.id)
    requestAnimationFrame(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }),
    )
  }

  const patchQuestion = (id: string, patch: Partial<Question>) =>
    update((s) => ({
      ...s,
      questions: s.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
    }))

  /** 드래그로 옮기기 */
  const relocateQuestion = (from: number, to: number) =>
    update((s) => {
      if (from === to || to < 0 || to >= s.questions.length) return s
      const next = [...s.questions]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved)
      return { ...s, questions: next }
    })

  const moveQuestion = (index: number, delta: number) =>
    update((s) => {
      const next = [...s.questions]
      const target = index + delta
      if (target < 0 || target >= next.length) return s
      ;[next[index], next[target]] = [next[target], next[index]]
      return { ...s, questions: next }
    })

  const duplicateQuestion = (index: number) => {
    if (atLimit) {
      toast(`질문은 최대 ${MAX_QUESTIONS}개까지 만들 수 있습니다.`)
      return
    }
    update((s) => {
      const src = s.questions[index]
      const copy: Question = {
        ...src,
        id: shortId(8),
        options: src.options?.map((o) => ({ ...o, id: shortId(6) })),
      }
      const next = [...s.questions]
      next.splice(index + 1, 0, copy)
      return { ...s, questions: next }
    })
  }

  const removeQuestion = (id: string) => {
    update((s) => ({ ...s, questions: s.questions.filter((q) => q.id !== id) }))
    setDeleteId(null)
  }

  const previewQuestions = useMemo(() => survey?.questions ?? [], [survey])

  if (loadError) {
    return (
      <div className="app">
        <NavBar
          title="설문 편집"
          left={
            <button className="btn-plain icon-btn" onClick={() => navigate('/')}>
              ‹ 목록
            </button>
          }
        />
        <div className="container">
          <div className="card card-pad">
            <p style={{ margin: 0 }}>{loadError}</p>
          </div>
        </div>
      </div>
    )
  }

  if (!survey) {
    return (
      <div className="app">
        <NavBar title="설문 편집" />
        <Loading />
      </div>
    )
  }

  return (
    <div className="app">
      <NavBar
        title={saving ? '저장 중…' : dirty ? '변경됨' : '저장됨'}
        left={
          <button className="btn-plain icon-btn" onClick={() => navigate('/')}>
            ‹ 목록
          </button>
        }
        right={
          <>
            {!sidePreview && (
              <button className="btn-plain icon-btn" onClick={() => setPreview(true)}>
                미리보기
              </button>
            )}
            <button className="btn-plain icon-btn" onClick={() => setShare(true)}>
              🔗
            </button>
          </>
        }
      />

      <div className="container wide">
        <div className={sidePreview ? 'split editor' : undefined}>
        <div>
        <div className="card">
          <div className="field">
            <label className="field-label">설문 제목</label>
            <input
              className="input"
              value={survey.title}
              onChange={(e) => update((s) => ({ ...s, title: e.target.value }))}
              placeholder="예) 초진 문진표"
            />
          </div>
          <div className="field">
            <label className="field-label">안내 문구</label>
            <textarea
              className="textarea"
              style={{ minHeight: 64 }}
              value={survey.description || ''}
              onChange={(e) => update((s) => ({ ...s, description: e.target.value }))}
              placeholder="환자가 설문 맨 위에서 보게 될 안내입니다."
            />
          </div>
          <div className="field">
            <label className="field-label">제출 완료 문구</label>
            <input
              className="input"
              value={survey.thanksMessage || ''}
              onChange={(e) => update((s) => ({ ...s, thanksMessage: e.target.value }))}
              placeholder="작성해 주셔서 감사합니다."
            />
          </div>
          <div className="field" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="grow" style={{ flex: 1 }}>
              <label className="field-label" style={{ marginBottom: 2 }}>
                응답 받기
              </label>
              <p className="hint" style={{ margin: 0 }}>
                꺼두면 링크를 열어도 작성할 수 없습니다.
              </p>
            </div>
            <Switch
              checked={survey.published}
              label="응답 받기"
              onChange={(v) => update((s) => ({ ...s, published: v }))}
            />
          </div>

          <div className="field" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="grow" style={{ flex: 1 }}>
              <label className="field-label" style={{ marginBottom: 2 }}>
                단계별로 진행
              </label>
              <p className="hint" style={{ margin: 0 }}>
                구분(§)마다 화면을 나눠 한 단계씩 보여줍니다. 문항이 많을 때 편합니다.
              </p>
            </div>
            <Switch
              checked={survey.settings?.pageMode === 'steps'}
              label="단계별로 진행"
              onChange={(v) =>
                update((s) => ({
                  ...s,
                  settings: { ...s.settings, pageMode: v ? 'steps' : 'single' },
                }))
              }
            />
          </div>

          <div className="field" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="grow" style={{ flex: 1 }}>
              <label className="field-label" style={{ marginBottom: 2 }}>
                작성 중 임시 저장
              </label>
              <p className="hint" style={{ margin: 0 }}>
                환자가 실수로 화면을 닫아도 적던 내용이 그 기기에 남아 이어서 쓸 수 있습니다.
              </p>
            </div>
            <Switch
              checked={survey.settings?.autosaveDraft !== false}
              label="작성 중 임시 저장"
              onChange={(v) =>
                update((s) => ({ ...s, settings: { ...s.settings, autosaveDraft: v } }))
              }
            />
          </div>
        </div>

        <div className="section-label">
          질문 {questionCount} / {MAX_QUESTIONS}
        </div>

        <p className="hint" style={{ margin: '0 0 10px 4px' }}>
          카드를 끌어서 순서를 바꿀 수 있습니다.
        </p>

        {survey.questions.map((q, index) => (
          <QuestionCard
            key={q.id}
            question={q}
            index={index}
            total={survey.questions.length}
            allQuestions={survey.questions}
            open={openId === q.id}
            dragging={dragIndex === index}
            dropTarget={dropIndex === index && dragIndex !== null && dragIndex !== index}
            onDragStart={() => setDragIndex(index)}
            onDragOver={() => setDropIndex(index)}
            onDrop={() => {
              if (dragIndex !== null) relocateQuestion(dragIndex, index)
              setDragIndex(null)
              setDropIndex(null)
            }}
            onDragEnd={() => {
              setDragIndex(null)
              setDropIndex(null)
            }}
            onToggle={() => setOpenId(openId === q.id ? null : q.id)}
            onPatch={(patch) => patchQuestion(q.id, patch)}
            onMove={(delta) => moveQuestion(index, delta)}
            onDuplicate={() => duplicateQuestion(index)}
            onDelete={() => setDeleteId(q.id)}
          />
        ))}

        <AddQuestionBar onAdd={addQuestion} disabled={atLimit} />

        {atLimit && (
          <p className="hint" style={{ textAlign: 'center', marginTop: 10 }}>
            질문 {MAX_QUESTIONS}개를 모두 사용했습니다.
          </p>
        )}

        <div className="btn-row" style={{ marginTop: 22 }}>
          <button
            className="btn btn-primary"
            style={{ flex: 1 }}
            onClick={() => void save()}
            disabled={saving}
          >
            저장
          </button>
          <button
            className="btn"
            style={{ flex: 1 }}
            onClick={() => navigate(`/admin/responses/${survey.id}`)}
          >
            응답 보기
          </button>
        </div>
        </div>

        {sidePreview && (
          <div className="pane">
            <div className="pane-title">
              <h2>환자 화면 미리보기</h2>
              <span className="badge blue">실시간</span>
            </div>
            <PreviewList
              questions={previewQuestions}
              answers={previewAnswers}
              onChange={(a) => setPreviewAnswers((prev) => ({ ...prev, [a.questionId]: a }))}
            />
          </div>
        )}
        </div>
      </div>

      <Sheet open={preview} onClose={() => setPreview(false)} title="환자 화면 미리보기">
        <div style={{ marginTop: 8 }}>
          <PreviewList
            questions={previewQuestions}
            answers={previewAnswers}
            onChange={(a) => setPreviewAnswers((prev) => ({ ...prev, [a.questionId]: a }))}
          />
        </div>
      </Sheet>

      <Sheet open={share} onClose={() => setShare(false)} title="환자용 링크">
        <ShareBody survey={survey} />
      </Sheet>

      <ConfirmSheet
        open={Boolean(deleteId)}
        title="이 질문을 삭제할까요?"
        onConfirm={() => deleteId && removeQuestion(deleteId)}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  )
}

/** 앞 문항의 답에 따라 이 문항을 보여줄지 정하는 편집 UI */
function ConditionEditor({
  question,
  allQuestions,
  onChange,
}: {
  question: Question
  allQuestions: Question[]
  onChange: (condition: Condition | undefined) => void
}) {
  const sources = conditionSources(allQuestions, question.id)
  const cond = question.showIf
  const source = sources.find((s) => s.id === cond?.questionId)
  const needsOption =
    cond?.operator === 'equals' ||
    cond?.operator === 'not_equals' ||
    cond?.operator === 'includes'
  const needsNumber = cond?.operator === 'gte' || cond?.operator === 'lte'

  if (sources.length === 0) {
    return (
      <>
        <div className="divider" />
        <p className="hint" style={{ margin: 0 }}>
          조건부 표시는 앞에 다른 문항이 있어야 설정할 수 있습니다.
        </p>
      </>
    )
  }

  return (
    <>
      <div className="divider" />
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
        <span className="grow" style={{ flex: 1, fontSize: 15 }}>
          조건부 표시
          <span className="hint" style={{ display: 'block' }}>
            {describeCondition(cond, allQuestions)}
          </span>
        </span>
        <Switch
          checked={Boolean(cond?.questionId)}
          label="조건부 표시"
          onChange={(on) =>
            onChange(
              on
                ? { questionId: sources[0].id, operator: 'equals', value: sources[0].options?.[0]?.id }
                : undefined,
            )
          }
        />
      </div>

      {cond?.questionId && (
        <div className="cond-box">
          <select
            className="select"
            value={cond.questionId}
            onChange={(e) => {
              const next = sources.find((s) => s.id === e.target.value)
              onChange({
                questionId: e.target.value,
                operator: 'equals',
                value: next?.options?.[0]?.id,
              })
            }}
          >
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.chartLabel || s.title}
              </option>
            ))}
          </select>

          <select
            className="select"
            style={{ marginTop: 8 }}
            value={cond.operator}
            onChange={(e) =>
              onChange({ ...cond, operator: e.target.value as ConditionOperator, value: undefined })
            }
          >
            {(Object.keys(OPERATOR_LABELS) as ConditionOperator[])
              .filter((op) => {
                const hasOptions = Boolean(source?.options?.length)
                if (op === 'includes') return source?.type === 'checkbox'
                if (op === 'equals' || op === 'not_equals') return hasOptions || source?.type === 'yesno'
                if (op === 'gte' || op === 'lte')
                  return source?.type === 'scale' || source?.type === 'number' || source?.type === 'rating'
                return true
              })
              .map((op) => (
                <option key={op} value={op}>
                  {OPERATOR_LABELS[op]}
                </option>
              ))}
          </select>

          {needsOption && source?.options?.length ? (
            <select
              className="select"
              style={{ marginTop: 8 }}
              value={String(cond.value ?? '')}
              onChange={(e) => onChange({ ...cond, value: e.target.value })}
            >
              <option value="">선택지를 고르세요</option>
              {source.options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : null}

          {needsOption && source?.type === 'yesno' && (
            <select
              className="select"
              style={{ marginTop: 8 }}
              value={String(cond.value ?? '')}
              onChange={(e) => onChange({ ...cond, value: e.target.value })}
            >
              <option value="">고르세요</option>
              <option value="true">예</option>
              <option value="false">아니오</option>
            </select>
          )}

          {needsNumber && (
            <input
              className="input"
              style={{ marginTop: 8 }}
              type="number"
              value={cond.value === undefined ? '' : String(cond.value)}
              placeholder="숫자"
              onChange={(e) =>
                onChange({ ...cond, value: e.target.value === '' ? undefined : Number(e.target.value) })
              }
            />
          )}
        </div>
      )}
    </>
  )
}

function PreviewList({
  questions,
  answers,
  onChange,
}: {
  questions: Question[]
  answers: Record<string, Answer>
  onChange: (answer: Answer) => void
}) {
  // 조건부 문항은 미리보기에서도 조건이 맞을 때만 나타납니다.
  const shown = questions.filter((q) => isVisible(q, answers))

  return (
    <div className="card">
      {shown.map((q) =>
        q.type === 'section' ? (
          <div key={q.id} style={{ padding: '18px 18px 4px' }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>{q.title}</div>
            {q.description && (
              <p className="hint" style={{ margin: '4px 0 0' }}>
                {q.description}
              </p>
            )}
          </div>
        ) : (
          <QuestionInput key={q.id} question={q} answer={answers[q.id]} onChange={onChange} />
        ),
      )}
    </div>
  )
}

function QuestionCard({
  question: q,
  index,
  total,
  allQuestions,
  open,
  dragging,
  dropTarget,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onToggle,
  onPatch,
  onMove,
  onDuplicate,
  onDelete,
}: {
  question: Question
  index: number
  total: number
  allQuestions: Question[]
  open: boolean
  dragging: boolean
  dropTarget: boolean
  onDragStart: () => void
  onDragOver: () => void
  onDrop: () => void
  onDragEnd: () => void
  onToggle: () => void
  onPatch: (patch: Partial<Question>) => void
  onMove: (delta: number) => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const isSection = q.type === 'section'
  const hasOptions = HAS_OPTIONS.includes(q.type)

  const setOption = (id: string, patch: Partial<{ label: string; allowText: boolean }>) =>
    onPatch({ options: (q.options || []).map((o) => (o.id === id ? { ...o, ...patch } : o)) })

  return (
    <div
      className={`q-card${isSection ? ' is-section' : ''}${dragging ? ' dragging' : ''}${
        dropTarget ? ' drop-target' : ''
      }`}
      draggable={!open}
      onDragStart={onDragStart}
      onDragOver={(e) => {
        e.preventDefault()
        onDragOver()
      }}
      onDrop={(e) => {
        e.preventDefault()
        onDrop()
      }}
      onDragEnd={onDragEnd}
    >
      <div className="q-head" onClick={onToggle}>
        <span className="q-num">{isSection ? '§' : index + 1}</span>
        <span className="grow" style={{ flex: 1, minWidth: 0 }}>
          <span className="row-title" style={{ display: 'block' }}>
            {q.title || '(제목 없음)'}
          </span>
          <span className="row-sub" style={{ display: 'block' }}>
            {TYPE_LABELS[q.type]}
            {q.required ? ' · 필수' : ''}
            {q.showIf?.questionId ? ' · 조건부' : ''}
          </span>
        </span>
        {q.showIf?.questionId && <span className="badge blue">조건</span>}
        <span className="chevron">{open ? '⌄' : '›'}</span>
      </div>

      {open && (
        <div className="q-body">
          <div style={{ margin: '12px 0' }}>
            <label className="field-label" style={{ fontSize: 14 }}>
              질문 유형
            </label>
            <select
              className="select"
              value={q.type}
              onChange={(e) => {
                const type = e.target.value as QuestionType
                const patch: Partial<Question> = { type }
                if (HAS_OPTIONS.includes(type) && !q.options?.length) {
                  patch.options = [
                    { id: shortId(6), label: '선택 1' },
                    { id: shortId(6), label: '선택 2' },
                  ]
                }
                if (type === 'scale' && q.max === undefined) {
                  patch.min = 0
                  patch.max = 10
                  patch.step = 1
                }
                onPatch(patch)
              }}
            >
              {Object.entries(TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div style={{ marginBottom: 12 }}>
            <label className="field-label" style={{ fontSize: 14 }}>
              {isSection ? '구분 제목' : '질문 내용'}
            </label>
            <textarea
              className="textarea"
              style={{ minHeight: 56 }}
              value={q.title}
              onChange={(e) => onPatch({ title: e.target.value })}
            />
          </div>

          <div style={{ marginBottom: 12 }}>
            <label className="field-label" style={{ fontSize: 14 }}>
              보조 설명 (선택)
            </label>
            <input
              className="input"
              value={q.description || ''}
              onChange={(e) => onPatch({ description: e.target.value })}
              placeholder="질문 아래 회색 글씨로 표시됩니다."
            />
          </div>

          {!isSection && (
            <div style={{ marginBottom: 12 }}>
              <label className="field-label" style={{ fontSize: 14 }}>
                차트 표기명 (선택)
              </label>
              <input
                className="input"
                value={q.chartLabel || ''}
                onChange={(e) => onPatch({ chartLabel: e.target.value })}
                placeholder="예) C.C. — 차트에 복사할 때 이 이름으로 나갑니다."
              />
            </div>
          )}

          {hasOptions && (
            <div style={{ marginBottom: 12 }}>
              <label className="field-label" style={{ fontSize: 14 }}>
                선택지
              </label>
              {(q.options || []).map((o) => (
                <div key={o.id} className="opt-row">
                  <input
                    className="input"
                    value={o.label}
                    onChange={(e) => setOption(o.id, { label: e.target.value })}
                  />
                  <button
                    className="icon-btn"
                    title="선택 시 직접 입력 칸 표시"
                    style={{ color: o.allowText ? 'var(--accent)' : undefined }}
                    onClick={() => setOption(o.id, { allowText: !o.allowText })}
                  >
                    ✏️
                  </button>
                  <button
                    className="icon-btn"
                    onClick={() =>
                      onPatch({ options: (q.options || []).filter((x) => x.id !== o.id) })
                    }
                    disabled={(q.options || []).length <= 1}
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button
                className="btn btn-small"
                onClick={() =>
                  onPatch({
                    options: [
                      ...(q.options || []),
                      { id: shortId(6), label: `선택 ${(q.options?.length || 0) + 1}` },
                    ],
                  })
                }
              >
                + 선택지 추가
              </button>
              <p className="hint" style={{ marginTop: 8 }}>
                ✏️ 를 켜면 그 선택지를 고를 때 직접 입력 칸이 함께 나타납니다. (예: 기타)
              </p>
            </div>
          )}

          {q.type === 'scale' && (
            <div style={{ marginBottom: 12 }}>
              <div className="grid-2">
                <div>
                  <label className="field-label" style={{ fontSize: 14 }}>
                    최소값
                  </label>
                  <input
                    className="input"
                    type="number"
                    value={q.min ?? 0}
                    onChange={(e) => onPatch({ min: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="field-label" style={{ fontSize: 14 }}>
                    최대값
                  </label>
                  <input
                    className="input"
                    type="number"
                    value={q.max ?? 10}
                    onChange={(e) => onPatch({ max: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div className="grid-2" style={{ marginTop: 10 }}>
                <div>
                  <label className="field-label" style={{ fontSize: 14 }}>
                    왼쪽 라벨
                  </label>
                  <input
                    className="input"
                    value={q.minLabel || ''}
                    onChange={(e) => onPatch({ minLabel: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label" style={{ fontSize: 14 }}>
                    오른쪽 라벨
                  </label>
                  <input
                    className="input"
                    value={q.maxLabel || ''}
                    onChange={(e) => onPatch({ maxLabel: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}

          {(q.type === 'short_text' || q.type === 'long_text' || q.type === 'number') && (
            <div style={{ marginBottom: 12 }}>
              <label className="field-label" style={{ fontSize: 14 }}>
                입력 안내 문구
              </label>
              <input
                className="input"
                value={q.placeholder || ''}
                onChange={(e) => onPatch({ placeholder: e.target.value })}
              />
            </div>
          )}

          {!isSection && (
            <div
              style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '16px 0 4px' }}
            >
              <span className="grow" style={{ flex: 1, fontSize: 15 }}>
                필수 항목
              </span>
              <Switch
                checked={Boolean(q.required)}
                label="필수 항목"
                onChange={(v) => onPatch({ required: v })}
              />
            </div>
          )}

          <ConditionEditor
            question={q}
            allQuestions={allQuestions}
            onChange={(showIf) => onPatch({ showIf })}
          />

          <div className="divider" />

          <div style={{ display: 'flex', gap: 4 }}>
            <button className="icon-btn" onClick={() => onMove(-1)} disabled={index === 0}>
              ↑ 위로
            </button>
            <button
              className="icon-btn"
              onClick={() => onMove(1)}
              disabled={index === total - 1}
            >
              ↓ 아래로
            </button>
            <button className="icon-btn" onClick={onDuplicate}>
              ⧉ 복제
            </button>
            <span style={{ flex: 1 }} />
            <button className="icon-btn" style={{ color: 'var(--red)' }} onClick={onDelete}>
              삭제
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function AddQuestionBar({
  onAdd,
  disabled,
}: {
  onAdd: (type: QuestionType) => void
  disabled: boolean
}) {
  const [open, setOpen] = useState(false)
  const [group, setGroup] = useState<'common' | 'all'>('common')

  const common: QuestionType[] = ['short_text', 'long_text', 'radio', 'checkbox', 'scale', 'section']
  const all = Object.keys(TYPE_LABELS) as QuestionType[]
  const list = group === 'common' ? common : all

  return (
    <>
      <button
        className="btn btn-block"
        style={{ marginTop: 6 }}
        onClick={() => setOpen(true)}
        disabled={disabled}
      >
        + 질문 추가
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title="질문 유형 선택">
        <div style={{ margin: '10px 0 14px' }}>
          <Segmented
            value={group}
            onChange={setGroup}
            options={[
              { value: 'common', label: '자주 쓰는 유형' },
              { value: 'all', label: '전체' },
            ]}
          />
        </div>
        <div className="card">
          {list.map((type) => (
            <button
              key={type}
              className="list-row"
              onClick={() => {
                onAdd(type)
                setOpen(false)
              }}
            >
              <span className="grow">
                <span className="row-title">{TYPE_LABELS[type]}</span>
              </span>
              <span className="chevron">›</span>
            </button>
          ))}
        </div>
      </Sheet>
    </>
  )
}
