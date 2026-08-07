const SOUND_KEY = 'gdys.sound.v1'

export function isSoundOn(): boolean {
  return localStorage.getItem(SOUND_KEY) !== '0'
}

export function setSoundOn(on: boolean): void {
  localStorage.setItem(SOUND_KEY, on ? '1' : '0')
}

/** 새 응답이 들어왔을 때 나는 짧은 알림음 (오디오 파일 없이 합성) */
export function playChime(): void {
  if (!isSoundOn()) return
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return
    const ctx = new Ctor()
    const now = ctx.currentTime

    // 도–솔 두 음을 짧게
    ;[
      { freq: 880, at: 0 },
      { freq: 1318.5, at: 0.13 },
    ].forEach(({ freq, at }) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, now + at)
      gain.gain.exponentialRampToValueAtTime(0.22, now + at + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.22)
      osc.connect(gain).connect(ctx.destination)
      osc.start(now + at)
      osc.stop(now + at + 0.25)
    })

    setTimeout(() => void ctx.close(), 700)
  } catch {
    /* 소리를 낼 수 없는 환경이면 무시 */
  }
}

/** 탭 제목에 안 읽은 응답 수를 표시합니다. */
export function setTitleBadge(count: number, base: string): void {
  document.title = count > 0 ? `(${count}) ${base}` : base
}
