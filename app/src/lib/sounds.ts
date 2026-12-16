// Sonidos del temporizador, generados al momento (sin archivos de audio, funcionan sin internet).
export type TimerSound = 'countdown' | 'start' | 'rest' | 'finish'

// Notas de cada sonido: [frecuencia en Hz, inicio en s, duración en s].
const NOTES: Record<TimerSound, [number, number, number][]> = {
  countdown: [[1000, 0, 0.2]],                                       // 3, 2, 1: bip de reloj de gym
  start: [[1500, 0, 0.75]],                                          // empieza: bip largo y agudo
  rest: [[700, 0, 0.25], [700, 0.35, 0.25]],                         // descanso: dos bips graves
  finish: [[1300, 0, 0.3], [1300, 0.4, 0.3], [1300, 0.8, 0.9]],     // terminado: alarma de 3 bips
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
    osc.type = 'square'                                              // sonido de alarma
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, t0 + start)
    gain.gain.exponentialRampToValueAtTime(0.3, t0 + start + 0.005)
    gain.gain.setValueAtTime(0.3, t0 + start + dur - 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur)
    // Filtro suave: suena fuerte como alarma pero sin chillar.
    const soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 3500
    osc.connect(soft); soft.connect(gain); gain.connect(ac.destination)
    osc.start(t0 + start); osc.stop(t0 + start + dur + 0.02)
  }
}
