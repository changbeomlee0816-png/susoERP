import { SignaturePad } from './SignaturePad'
import type { Answer, Question } from '../types'

/** 키(cm)·몸무게(kg) 로 BMI 를 계산합니다. */
export function bmiOf(heightCm: number, weightKg: number): number | null {
  if (!heightCm || !weightKg || heightCm < 50 || heightCm > 250) return null
  const m = heightCm / 100
  const bmi = weightKg / (m * m)
  return Number.isFinite(bmi) ? Math.round(bmi * 10) / 10 : null
}

function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 3) return digits
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`
  if (digits.length <= 10) return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`
}

interface Props {
  question: Question
  answer: Answer | undefined
  onChange: (answer: Answer) => void
  invalid?: boolean
}

export function QuestionInput({ question: q, answer, onChange, invalid }: Props) {
  const value = answer?.value ?? null
  const text = answer?.text ?? ''

  const set = (v: Answer['value'], t?: string) =>
    onChange({ questionId: q.id, value: v, ...(t !== undefined ? { text: t } : { text }) })

  if (q.type === 'section') {
    return (
      <div className="card card-pad" style={{ background: 'transparent', boxShadow: 'none' }}>
        <div className="section-label" style={{ margin: '4px 0 0', fontSize: 15, fontWeight: 700 }}>
          {q.title}
        </div>
        {q.description && (
          <p className="hint" style={{ margin: '6px 0 0' }}>
            {q.description}
          </p>
        )}
      </div>
    )
  }

  const body = () => {
    switch (q.type) {
      case 'short_text':
        return (
          <input
            className="input"
            value={typeof value === 'string' ? value : ''}
            placeholder={q.placeholder}
            onChange={(e) => set(e.target.value)}
          />
        )

      case 'long_text':
        return (
          <textarea
            className="textarea"
            value={typeof value === 'string' ? value : ''}
            placeholder={q.placeholder}
            onChange={(e) => set(e.target.value)}
          />
        )

      case 'number':
        return (
          <input
            className="input"
            type="number"
            inputMode="decimal"
            value={value === null || value === undefined ? '' : String(value)}
            placeholder={q.placeholder}
            min={q.min}
            max={q.max}
            onChange={(e) => set(e.target.value === '' ? null : Number(e.target.value))}
          />
        )

      case 'date':
        return (
          <input
            className="input"
            type="date"
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => set(e.target.value)}
          />
        )

      case 'time':
        return (
          <input
            className="input"
            type="time"
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => set(e.target.value)}
          />
        )

      case 'phone':
        return (
          <input
            className="input"
            type="tel"
            inputMode="numeric"
            placeholder={q.placeholder || '010-0000-0000'}
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => set(formatPhone(e.target.value))}
          />
        )

      case 'bmi': {
        const height = typeof value === 'number' ? value : null
        const weight = answer?.text ? Number(answer.text) : null
        const bmi = height && weight ? bmiOf(height, weight) : null
        return (
          <div>
            <div className="grid-2">
              <div>
                <span className="unit-label">키 (cm)</span>
                <input
                  className="input"
                  type="number"
                  inputMode="decimal"
                  value={height ?? ''}
                  onChange={(e) =>
                    set(e.target.value === '' ? null : Number(e.target.value), answer?.text ?? '')
                  }
                />
              </div>
              <div>
                <span className="unit-label">몸무게 (kg)</span>
                <input
                  className="input"
                  type="number"
                  inputMode="decimal"
                  value={answer?.text ?? ''}
                  onChange={(e) => set(height, e.target.value)}
                />
              </div>
            </div>
            {bmi !== null && (
              <p className="hint" style={{ margin: '8px 0 0' }}>
                체질량지수(BMI) <strong style={{ color: 'var(--accent)' }}>{bmi}</strong>
              </p>
            )}
          </div>
        )
      }

      case 'signature':
        return (
          <SignaturePad
            value={typeof value === 'string' && value ? value : null}
            onChange={(dataUrl) => set(dataUrl)}
          />
        )

      case 'select':
        return (
          <select
            className="select"
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => set(e.target.value)}
          >
            <option value="">선택해 주세요</option>
            {(q.options || []).map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        )

      case 'yesno':
        return (
          <div>
            {[
              { v: true, label: '예' },
              { v: false, label: '아니오' },
            ].map((o) => (
              <label key={String(o.v)} className={`choice${value === o.v ? ' selected' : ''}`}>
                <input
                  type="radio"
                  name={q.id}
                  checked={value === o.v}
                  onChange={() => set(o.v)}
                />
                <span className="tick">{value === o.v ? '✓' : ''}</span>
                <span className="choice-label">{o.label}</span>
              </label>
            ))}
          </div>
        )

      case 'consent':
        return (
          <label className={`choice${value === true ? ' selected' : ''}`}>
            <input type="checkbox" checked={value === true} onChange={(e) => set(e.target.checked)} />
            <span className="tick square">{value === true ? '✓' : ''}</span>
            <span className="choice-label">위 내용에 동의합니다</span>
          </label>
        )

      case 'radio':
        return (
          <div>
            {(q.options || []).map((o) => {
              const selected = value === o.id
              return (
                <div key={o.id}>
                  <label className={`choice${selected ? ' selected' : ''}`}>
                    <input
                      type="radio"
                      name={q.id}
                      checked={selected}
                      onChange={() => set(o.id, o.allowText ? text : '')}
                    />
                    <span className="tick">{selected ? '✓' : ''}</span>
                    <span className="choice-label">{o.label}</span>
                  </label>
                  {selected && o.allowText && (
                    <input
                      className="input sub-input"
                      placeholder="직접 입력"
                      value={text}
                      onChange={(e) => set(o.id, e.target.value)}
                    />
                  )}
                </div>
              )
            })}
          </div>
        )

      case 'checkbox': {
        const list = Array.isArray(value) ? value : []
        const textOptionIds = (q.options || []).filter((o) => o.allowText).map((o) => o.id)
        const showText = list.some((id) => textOptionIds.includes(id))
        return (
          <div>
            {(q.options || []).map((o) => {
              const selected = list.includes(o.id)
              return (
                <label key={o.id} className={`choice${selected ? ' selected' : ''}`}>
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => {
                      const next = selected ? list.filter((v) => v !== o.id) : [...list, o.id]
                      set(next)
                    }}
                  />
                  <span className="tick square">{selected ? '✓' : ''}</span>
                  <span className="choice-label">{o.label}</span>
                </label>
              )
            })}
            {showText && (
              <input
                className="input sub-input"
                placeholder="직접 입력"
                value={text}
                onChange={(e) => set(list, e.target.value)}
              />
            )}
          </div>
        )
      }

      case 'scale': {
        const min = q.min ?? 0
        const max = q.max ?? 10
        const current = typeof value === 'number' ? value : null
        return (
          <div className="scale-wrap">
            <div className={`scale-value${current === null ? ' empty' : ''}`}>
              {current === null ? '–' : current}
            </div>
            <input
              type="range"
              min={min}
              max={max}
              step={q.step ?? 1}
              value={current ?? Math.round((min + max) / 2)}
              onChange={(e) => set(Number(e.target.value))}
            />
            <div className="scale-ends">
              <span>
                {min} {q.minLabel || ''}
              </span>
              <span>
                {q.maxLabel || ''} {max}
              </span>
            </div>
          </div>
        )
      }

      case 'rating': {
        const current = typeof value === 'number' ? value : 0
        return (
          <div className="stars">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`${n}점`}
                className={`star${n <= current ? ' on' : ''}`}
                onClick={() => set(n)}
              >
                ★
              </button>
            ))}
          </div>
        )
      }

      default:
        return null
    }
  }

  return (
    <div
      className="field"
      style={invalid ? { boxShadow: 'inset 3px 0 0 var(--red)' } : undefined}
    >
      <label className="field-label">
        {q.title}
        {q.required && <span className="req">*</span>}
      </label>
      {q.description && <p className="field-desc">{q.description}</p>}
      {body()}
      {invalid && (
        <p className="hint" style={{ color: 'var(--red)', marginTop: 8, marginBottom: 0 }}>
          필수 항목입니다.
        </p>
      )}
    </div>
  )
}

/** 필수 항목이 채워졌는지 */
export function isAnswered(q: Question, a: Answer | undefined): boolean {
  if (q.type === 'section') return true
  if (!a) return false
  const { value } = a
  if (q.type === 'checkbox') return Array.isArray(value) && value.length > 0
  if (q.type === 'consent') return value === true
  if (q.type === 'yesno') return typeof value === 'boolean'
  if (q.type === 'bmi') return typeof value === 'number' && Boolean(a.text?.trim())
  if (q.type === 'signature') return typeof value === 'string' && value.startsWith('data:image')
  if (value === null || value === undefined) return false
  if (typeof value === 'string') return value.trim() !== ''
  return true
}
