import type { Question, QuestionOption, Survey } from '../types'
import { shortId } from './id'

function opts(...labels: (string | [string, true])[]): QuestionOption[] {
  return labels.map((l) => {
    const isTuple = Array.isArray(l)
    return {
      id: shortId(6),
      label: isTuple ? l[0] : l,
      ...(isTuple ? { allowText: true } : {}),
    }
  })
}

function q(question: Omit<Question, 'id'>): Question {
  return { id: shortId(8), ...question }
}

/** 일반 초진 문진표 (외과 외래 기준) */
export function intakeQuestions(): Question[] {
  return [
    q({
      type: 'section',
      title: '기본 정보',
      description: '진료 접수를 위해 필요한 최소한의 정보만 여쭙습니다.',
    }),
    q({ type: 'short_text', title: '성함', required: true, placeholder: '홍길동', chartLabel: '성명' }),
    q({
      type: 'radio',
      title: '성별',
      required: true,
      options: opts('남', '여'),
      chartLabel: '성별',
    }),
    q({ type: 'date', title: '생년월일', required: true, chartLabel: '생년월일' }),
    q({
      type: 'short_text',
      title: '연락처',
      description: '검사 결과 안내에 사용됩니다.',
      placeholder: '010-0000-0000',
      chartLabel: '연락처',
    }),

    q({ type: 'section', title: '내원 사유' }),
    q({
      type: 'long_text',
      title: '어떤 증상으로 오셨나요?',
      description: '가장 불편한 증상을 자유롭게 적어주세요.',
      required: true,
      placeholder: '예) 3일 전부터 오른쪽 아랫배가 아픕니다.',
      chartLabel: 'C.C.',
    }),
    q({
      type: 'radio',
      title: '증상이 시작된 시기',
      options: opts('오늘', '2~3일 전', '1주일 전', '1개월 이내', '3개월 이상', ['기타', true]),
      chartLabel: 'Onset',
    }),
    q({
      type: 'checkbox',
      title: '불편한 부위 (중복 선택 가능)',
      options: opts(
        '머리/목',
        '가슴',
        '복부',
        '허리/등',
        '팔/어깨',
        '다리/무릎',
        '항문/직장',
        '피부/상처',
        '유방',
        ['기타', true],
      ),
      chartLabel: '부위',
    }),
    q({
      type: 'scale',
      title: '통증 정도',
      description: '0은 통증 없음, 10은 참기 힘든 통증입니다.',
      min: 0,
      max: 10,
      step: 1,
      minLabel: '없음',
      maxLabel: '매우 심함',
      chartLabel: 'NRS',
    }),
    q({
      type: 'checkbox',
      title: '동반 증상',
      options: opts(
        '발열',
        '오한',
        '구역/구토',
        '설사',
        '변비',
        '혈변',
        '체중 감소',
        '부종',
        '저림',
        '없음',
      ),
      chartLabel: '동반증상',
    }),

    q({ type: 'section', title: '과거력 및 복용약' }),
    q({
      type: 'checkbox',
      title: '현재 치료 중이거나 진단받은 질환',
      options: opts(
        '고혈압',
        '당뇨',
        '고지혈증',
        '심장질환',
        '뇌졸중',
        '간질환',
        '신장질환',
        '갑상선질환',
        '결핵',
        '암',
        '없음',
        ['기타', true],
      ),
      chartLabel: 'PMHx',
    }),
    q({
      type: 'long_text',
      title: '현재 복용 중인 약',
      description: '아스피린, 항혈전제(와파린·플라빅스 등)를 드시면 꼭 적어주세요.',
      placeholder: '예) 혈압약, 아스피린 100mg',
      chartLabel: '복용약',
    }),
    q({
      type: 'radio',
      title: '항혈전제(아스피린·와파린·플라빅스 등)를 복용 중이신가요?',
      options: opts('아니오', '예', '잘 모르겠음'),
      chartLabel: '항혈전제',
    }),
    q({
      type: 'long_text',
      title: '약물 / 음식 알레르기',
      placeholder: '없으면 "없음"이라고 적어주세요.',
      chartLabel: 'Allergy',
    }),
    q({
      type: 'long_text',
      title: '과거 수술 이력',
      description: '수술명과 대략적인 연도를 적어주세요.',
      placeholder: '예) 2019년 담낭절제술',
      chartLabel: '수술력',
    }),
    q({
      type: 'radio',
      title: '마취 중 문제가 있었던 적이 있나요?',
      options: opts('아니오', ['예', true], '수술 경험 없음'),
      chartLabel: '마취이상',
    }),
    q({
      type: 'checkbox',
      title: '가족력',
      options: opts('고혈압', '당뇨', '심장질환', '뇌졸중', '암', '없음', ['기타', true]),
      chartLabel: 'FHx',
    }),

    q({ type: 'section', title: '생활 습관' }),
    q({
      type: 'radio',
      title: '흡연',
      options: opts('비흡연', ['현재 흡연 (하루 갑 수 / 기간)', true], '금연함'),
      chartLabel: '흡연',
    }),
    q({
      type: 'radio',
      title: '음주',
      options: opts('안 함', '주 1회 이하', '주 2~3회', '주 4회 이상'),
      chartLabel: '음주',
    }),
    q({
      type: 'radio',
      title: '임신 중이거나 가능성이 있으신가요?',
      description: '해당하시는 분만 답해주세요.',
      options: opts('해당 없음', '아니오', '임신 중', '가능성 있음'),
      chartLabel: '임신',
    }),

    q({ type: 'section', title: '방문 경로 및 동의' }),
    q({
      type: 'radio',
      title: '본원을 어떻게 알고 오셨나요?',
      options: opts('지인 소개', '인터넷 검색', '간판을 보고', '타 병원 의뢰', '재진', ['기타', true]),
      chartLabel: '방문경로',
    }),
    q({
      type: 'consent',
      title: '진료 목적의 개인정보 수집·이용에 동의합니다.',
      description:
        '수집 항목: 성명, 생년월일, 연락처, 증상 및 병력 / 목적: 진료 및 상담 / 보유 기간: 의료법에 따른 진료기록 보존 기간',
      required: true,
      chartLabel: '개인정보동의',
    }),
  ]
}

/** 진료 후 만족도 조사 */
export function satisfactionQuestions(): Question[] {
  return [
    q({ type: 'section', title: '오늘 진료는 어떠셨나요?', description: '1분이면 충분합니다.' }),
    q({ type: 'rating', title: '전반적인 만족도', required: true, chartLabel: '만족도' }),
    q({ type: 'rating', title: '의료진 설명의 충분함', chartLabel: '설명' }),
    q({ type: 'rating', title: '직원 응대 친절도', chartLabel: '응대' }),
    q({
      type: 'radio',
      title: '대기 시간은 어떠셨나요?',
      options: opts('10분 이내', '10~30분', '30분~1시간', '1시간 이상'),
      chartLabel: '대기시간',
    }),
    q({
      type: 'scale',
      title: '본원을 지인에게 추천하시겠습니까?',
      min: 0,
      max: 10,
      step: 1,
      minLabel: '전혀 아님',
      maxLabel: '매우 그렇다',
      chartLabel: 'NPS',
    }),
    q({ type: 'long_text', title: '더 나은 진료를 위해 하고 싶은 말씀', chartLabel: '의견' }),
  ]
}

export interface TemplateDef {
  key: string
  name: string
  emoji: string
  summary: string
  build: () => { title: string; description: string; questions: Question[] }
}

export const TEMPLATES: TemplateDef[] = [
  {
    key: 'intake',
    name: '초진 문진표',
    emoji: '🩺',
    summary: '인적사항 · 내원사유 · 과거력 · 복용약 · 생활습관 · 동의 (24문항)',
    build: () => ({
      title: '초진 문진표',
      description: '진료 전 아래 내용을 작성해 주세요. 작성해 주신 내용은 진료에만 사용됩니다.',
      questions: intakeQuestions(),
    }),
  },
  {
    key: 'satisfaction',
    name: '진료 만족도 조사',
    emoji: '💬',
    summary: '만족도 · 설명 · 응대 · 대기시간 · 추천지수 (7문항)',
    build: () => ({
      title: '진료 만족도 조사',
      description: '더 나은 진료를 위해 소중한 의견을 들려주세요.',
      questions: satisfactionQuestions(),
    }),
  },
  {
    key: 'blank',
    name: '빈 설문',
    emoji: '✨',
    summary: '처음부터 직접 만들기',
    build: () => ({
      title: '새 설문',
      description: '',
      questions: [q({ type: 'short_text', title: '성함', required: true, chartLabel: '성명' })],
    }),
  },
]

export function newSurveyFromTemplate(key: string): Survey {
  const template = TEMPLATES.find((t) => t.key === key) ?? TEMPLATES[0]
  const built = template.build()
  const now = new Date().toISOString()
  return {
    id: shortId(10),
    title: built.title,
    description: built.description,
    thanksMessage: '작성해 주셔서 감사합니다. 접수창구에 말씀해 주세요.',
    questions: built.questions,
    published: true,
    createdAt: now,
    updatedAt: now,
  }
}
