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
  // 조건부 표시에 쓰려면 선택지 id 를 미리 잡아둬야 합니다.
  const sexOptions = opts('남', '여')
  const femaleId = sexOptions[1].id
  const sex = q({
    type: 'radio',
    title: '성별',
    required: true,
    options: sexOptions,
    chartLabel: '성별',
  })

  const anticoagOptions = opts('아니오', '예', '잘 모르겠음')
  const anticoag = q({
    type: 'radio',
    title: '항혈전제(아스피린·와파린·플라빅스 등)를 복용 중이신가요?',
    options: anticoagOptions,
    chartLabel: '항혈전제',
  })

  const smokeOptions = opts('비흡연', ['현재 흡연', true], '금연함')
  const smoking = q({
    type: 'radio',
    title: '흡연',
    options: smokeOptions,
    chartLabel: '흡연',
  })

  return [
    q({
      type: 'section',
      title: '기본 정보',
      description: '진료 접수를 위해 필요한 최소한의 정보만 여쭙습니다.',
    }),
    q({ type: 'short_text', title: '성함', required: true, placeholder: '홍길동', chartLabel: '성명' }),
    sex,
    q({ type: 'date', title: '생년월일', required: true, chartLabel: '생년월일' }),
    q({
      type: 'phone',
      title: '연락처',
      description: '검사 결과 안내에 사용됩니다.',
      chartLabel: '연락처',
    }),
    q({ type: 'bmi', title: '키와 몸무게', chartLabel: '신체계측' }),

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
    anticoag,
    q({
      type: 'short_text',
      title: '항혈전제 약 이름과 복용 기간',
      description: '아시는 만큼만 적어주세요.',
      chartLabel: '항혈전제 상세',
      showIf: { questionId: anticoag.id, operator: 'equals', value: anticoagOptions[1].id },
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
    smoking,
    q({
      type: 'short_text',
      title: '하루 흡연량과 기간',
      placeholder: '예) 하루 반 갑, 20년',
      chartLabel: '흡연량',
      showIf: { questionId: smoking.id, operator: 'equals', value: smokeOptions[1].id },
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
      options: opts('아니오', '임신 중', '가능성 있음'),
      chartLabel: '임신',
      // 성별에서 '여'를 고른 경우에만 표시됩니다.
      showIf: { questionId: sex.id, operator: 'equals', value: femaleId },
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
    q({
      type: 'signature',
      title: '서명',
      description: '위 동의 내용을 확인하셨다면 서명해 주세요.',
      chartLabel: '서명',
    }),
  ]
}

/** 수술 전 문진표 (외과) */
export function preOpQuestions(): Question[] {
  const anesthesia = q({
    type: 'radio',
    title: '이전에 마취를 받은 적이 있으신가요?',
    options: opts('없음', '있음'),
    chartLabel: '마취력',
  })
  const anesthesiaOptions = anesthesia.options!

  const stopped = q({
    type: 'radio',
    title: '항혈전제(아스피린 등)를 중단하셨나요?',
    options: opts('복용하지 않음', '중단함', '아직 복용 중'),
    chartLabel: '항혈전제 중단',
  })
  const stoppedOptions = stopped.options!

  return [
    q({
      type: 'section',
      title: '수술 전 확인',
      description: '안전한 수술을 위해 반드시 사실대로 적어주세요.',
    }),
    q({ type: 'short_text', title: '성함', required: true, chartLabel: '성명' }),
    q({ type: 'date', title: '생년월일', required: true, chartLabel: '생년월일' }),
    q({ type: 'short_text', title: '수술 예정 부위/術式', chartLabel: '수술명' }),
    q({ type: 'bmi', title: '키와 몸무게', chartLabel: '신체계측' }),

    q({ type: 'section', title: '마취 관련' }),
    anesthesia,
    q({
      type: 'long_text',
      title: '마취 중 문제가 있었다면 어떤 일이었나요?',
      chartLabel: '마취 이상',
      showIf: { questionId: anesthesia.id, operator: 'equals', value: anesthesiaOptions[1].id },
    }),
    q({
      type: 'checkbox',
      title: '해당하는 항목을 모두 골라주세요',
      options: opts(
        '틀니·흔들리는 치아',
        '천식',
        '수면무호흡',
        '고혈압',
        '당뇨',
        '심장질환',
        '뇌졸중',
        '간·신장 질환',
        '해당 없음',
      ),
      chartLabel: '마취 위험인자',
    }),

    q({ type: 'section', title: '복용약 · 금식' }),
    stopped,
    q({
      type: 'date',
      title: '항혈전제를 마지막으로 복용한 날',
      chartLabel: '항혈전제 최종복용',
      showIf: { questionId: stopped.id, operator: 'equals', value: stoppedOptions[1].id },
    }),
    q({
      type: 'long_text',
      title: '현재 복용 중인 모든 약',
      placeholder: '없으면 "없음"',
      chartLabel: '복용약',
    }),
    q({ type: 'long_text', title: '약물 알레르기', chartLabel: 'Allergy' }),
    q({
      type: 'radio',
      title: '수술 전 금식 안내를 들으셨나요?',
      options: opts('예', '아니오'),
      required: true,
      chartLabel: '금식안내',
    }),
    q({ type: 'time', title: '마지막으로 음식을 드신 시각', chartLabel: 'NPO' }),

    q({ type: 'section', title: '동의' }),
    q({
      type: 'consent',
      title: '위 내용이 사실과 다름이 없음을 확인합니다.',
      required: true,
      chartLabel: '문진확인',
    }),
    q({ type: 'signature', title: '환자(보호자) 서명', chartLabel: '서명' }),
  ]
}

/** 통증 평가 (정형·외과 재진) */
export function painQuestions(): Question[] {
  return [
    q({ type: 'section', title: '오늘의 통증' }),
    q({ type: 'short_text', title: '성함', required: true, chartLabel: '성명' }),
    q({
      type: 'checkbox',
      title: '아픈 부위',
      required: true,
      options: opts(
        '목',
        '어깨',
        '팔/팔꿈치',
        '손목/손',
        '등',
        '허리',
        '엉덩이',
        '무릎',
        '발목/발',
        ['기타', true],
      ),
      chartLabel: '부위',
    }),
    q({
      type: 'scale',
      title: '지금 통증 정도',
      required: true,
      min: 0,
      max: 10,
      step: 1,
      minLabel: '없음',
      maxLabel: '매우 심함',
      chartLabel: 'NRS',
    }),
    q({
      type: 'scale',
      title: '가장 아팠을 때',
      min: 0,
      max: 10,
      step: 1,
      minLabel: '없음',
      maxLabel: '매우 심함',
      chartLabel: 'NRS(최대)',
    }),
    q({
      type: 'checkbox',
      title: '통증의 양상',
      options: opts('쑤심', '찌릿함', '화끈거림', '저림', '뻐근함', '당김'),
      chartLabel: '양상',
    }),
    q({
      type: 'checkbox',
      title: '언제 심해지나요?',
      options: opts('아침', '활동할 때', '오래 앉아 있을 때', '밤', '날씨가 궂을 때'),
      chartLabel: '악화요인',
    }),
    q({
      type: 'radio',
      title: '지난 방문과 비교하면?',
      options: opts('많이 좋아짐', '조금 좋아짐', '비슷함', '조금 나빠짐', '많이 나빠짐'),
      chartLabel: '경과',
    }),
    q({
      type: 'radio',
      title: '일상생활에 지장이 있나요?',
      options: opts('없음', '조금 있음', '많이 있음', '거동이 어려움'),
      chartLabel: 'ADL',
    }),
    q({ type: 'long_text', title: '더 하실 말씀', chartLabel: '기타' }),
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
    summary: '인적사항 · BMI · 내원사유 · 과거력 · 복용약 · 생활습관 · 동의 서명 (25문항)',
    build: () => ({
      title: '초진 문진표',
      description: '진료 전 아래 내용을 작성해 주세요. 작성해 주신 내용은 진료에만 사용됩니다.',
      questions: intakeQuestions(),
    }),
  },
  {
    key: 'preop',
    name: '수술 전 문진표',
    emoji: '🩹',
    summary: '마취력 · 위험인자 · 항혈전제 중단 · 금식 · 동의 서명 (15문항)',
    build: () => ({
      title: '수술 전 문진표',
      description: '안전한 수술을 위한 문진입니다. 사실대로 정확히 적어주세요.',
      questions: preOpQuestions(),
    }),
  },
  {
    key: 'pain',
    name: '통증 평가',
    emoji: '📈',
    summary: '부위 · NRS · 양상 · 악화요인 · 경과 비교 (9문항)',
    build: () => ({
      title: '통증 평가',
      description: '오늘의 통증 상태를 알려주세요.',
      questions: painQuestions(),
    }),
  },
  {
    key: 'satisfaction',
    name: '진료 만족도 조사',
    emoji: '💬',
    summary: '만족도 · 설명 · 응대 · 대기시간 · 추천지수 (6문항)',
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
    settings: { pageMode: 'single', autosaveDraft: true },
    createdAt: now,
    updatedAt: now,
  }
}
