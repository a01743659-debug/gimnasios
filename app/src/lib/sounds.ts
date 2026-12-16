// Sonidos del temporizador, generados al momento (sin archivos de audio, funcionan sin internet).
export type TimerSound = 'countdown' | 'start' | 'rest' | 'finish'

// Notas de cada sonido: [frecuencia en Hz, inicio en s, duración en s].
const NOTES: Record<TimerSound, [number, number, number][]> = {
  countdown: [[880, 0, 0.12]],                                       // 3, 2, 1: pitido corto
  start: [[660, 0, 0.12], [990, 0.14, 0.3]],                         // empieza: dos tonos que suben
  rest: [[740, 0, 0.18], [494, 0.2, 0.4]],                           // descanso: dos tonos que bajan
  finish: [[523, 0, 0.15], [659, 0.16, 0.15], [784, 0.32, 0.15], [1047, 0.48, 0.6]], // terminado: melodía corta
}
const VIBRATION: Record<TimerSound, number | number[]> = { countdown: 60, start: 250, rest: [120, 80, 120], finish: [200, 100, 200, 100, 400] }

let ctx: AudioContext | null = null

/** Crea o despierta el audio. Llamarlo en un toque del usuario (iPhone solo deja sonar así). */
export function unlockAudio() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return null
    if (!ctx) {
      ctx = new Ctx()
      // iPhone: un sonido mudo dentro del toque deja el audio desbloqueado para siempre.
      const src = ctx.createBufferSource()
      src.buffer = ctx.createBuffer(1, 1, 22050)
      src.connect(ctx.destination); src.start(0)
    }
    // 'suspended' o 'interrupted' (iPhone tras bloquear pantalla o una llamada): despertarlo.
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    return ctx
  } catch { return null }
}

export function playSound(sound: TimerSound) {
  navigator.vibrate?.(VIBRATION[sound])
  const ac = unlockAudio()
  if (!ac) return
  const t0 = ac.currentTime + 0.02
  for (const [freq, start, dur] of NOTES[sound]) {
    const osc = ac.createOscillator(), gain = ac.createGain()
    osc.type = sound === 'rest' ? 'sine' : 'triangle'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t0 + start)
    gain.gain.exponentialRampToValueAtTime(0.35, t0 + start + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur)
    osc.connect(gain); gain.connect(ac.destination)
    osc.start(t0 + start); osc.stop(t0 + start + dur + 0.02)
  }
}
