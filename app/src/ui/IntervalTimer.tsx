// Pantalla completa del temporizador por intervalos (calentamientos, circuitos).
// Cuenta con el reloj real (no con ticks), así no se atrasa si el celular frena la página.
import { useCallback, useEffect, useRef, useState } from 'react'
import { buildSteps, clock, totalSeconds, type TimerConfig } from '../lib/timer'

const LOOK = {
  prepare: { label: 'Prepárate', bg: 'bg-amber-300', fg: 'text-ink' },
  work: { label: 'Trabajo', bg: 'bg-emerald-500', fg: 'text-ink' },
  rest: { label: 'Descanso', bg: 'bg-sky-700', fg: 'text-white' },
} as const

function beep(long = false) {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx(), osc = ctx.createOscillator(), gain = ctx.createGain()
    osc.frequency.value = long ? 880 : 660
    osc.connect(gain); gain.connect(ctx.destination)
    gain.gain.value = 0.2
    osc.start(); osc.stop(ctx.currentTime + (long ? 0.45 : 0.15))
    osc.onended = () => void ctx.close()
  } catch { /* sin audio: solo se ve */ }
  navigator.vibrate?.(long ? 300 : 80)
}

export function IntervalTimer({ title, names, config, onClose }:
  { title: string; names: string[]; config: TimerConfig; onClose: () => void }) {
  const [steps] = useState(() => buildSteps(names, config))
  const [index, setIndex] = useState(0)
  const [left, setLeft] = useState(steps[0]?.seconds ?? 0)
  const [running, setRunning] = useState(true)
  const deadline = useRef(Date.now() + left * 1000)
  const lastBeep = useRef(-1)
  const finished = index >= steps.length

  const goTo = useCallback((i: number) => {
    setIndex(i)
    const s = steps[i]
    if (!s) { beep(true); return }
    setLeft(s.seconds)
    deadline.current = Date.now() + s.seconds * 1000
    lastBeep.current = -1
    beep(true)
  }, [steps])

  useEffect(() => {
    if (!running || finished) return
    const id = setInterval(() => {
      const ms = deadline.current - Date.now()
      if (ms <= 0) { goTo(index + 1); return }
      const sec = Math.ceil(ms / 1000)
      if (sec <= 3 && sec !== lastBeep.current) { lastBeep.current = sec; beep() }
      setLeft(ms / 1000)
    }, 200)
    return () => clearInterval(id)
  }, [running, finished, index, goTo])

  // Mantiene la pantalla encendida mientras corre (si el navegador lo permite).
  useEffect(() => {
    if (!running || finished || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    navigator.wakeLock.request('screen').then((l) => { lock = l }).catch(() => {})
    return () => { void lock?.release() }
  }, [running, finished])

  function toggle() {
    if (running) setRunning(false)
    else { deadline.current = Date.now() + left * 1000; setRunning(true) }
  }

  const step = steps[index]
  const look = finished ? { label: '¡Terminado!', bg: 'bg-ink', fg: 'text-white' } : LOOK[step.kind]
  const next = steps.slice(index + 1).find((s) => s.kind === 'work')
  const remainingTotal = finished ? 0 : left + totalSeconds(steps.slice(index + 1))

  return (
    <div role="dialog" aria-modal="true" aria-label={`Temporizador: ${title}`}
      className={`fixed inset-0 z-50 flex flex-col ${look.bg} ${look.fg} transition-colors`}>
      <div className="flex items-center justify-between gap-3 p-4">
        <p className="font-semibold truncate">{title}</p>
        <button type="button" onClick={onClose} className="min-h-12 px-4 rounded-full bg-black/15 font-semibold cursor-pointer">Cerrar</button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center gap-2 px-4 text-center" aria-live="polite">
        <p className="font-display text-2xl font-bold uppercase tracking-wide">{look.label}</p>
        {!finished && <p className="font-display font-bold tabular-nums leading-none text-[28vw] sm:text-[160px]" aria-label="Tiempo restante">{clock(left)}</p>}
        {!finished && <p className="text-3xl font-bold">{step.kind === 'rest' ? `Sigue: ${step.name}` : step.name}</p>}
        {finished && <p className="text-xl">Buen trabajo. Ya puedes marcar los ejercicios.</p>}
      </div>

      {!finished && (
        <div className="grid grid-cols-3 items-center gap-2 p-4 bg-black/10 text-center">
          <div><p className="text-[13px] uppercase opacity-80">Vuelta</p><p className="text-3xl font-bold tabular-nums">{step.round}/{config.rounds}</p></div>
          <button type="button" onClick={toggle} aria-label={running ? 'Pausar' : 'Continuar'}
            className="mx-auto size-20 rounded-full bg-black/80 text-white text-3xl cursor-pointer">{running ? '❚❚' : '▶'}</button>
          <div><p className="text-[13px] uppercase opacity-80">Total</p><p className="text-3xl font-bold tabular-nums">{clock(remainingTotal)}</p></div>
          <button type="button" onClick={() => index > 0 && goTo(index - 1)} disabled={index === 0}
            className="min-h-12 rounded-xl bg-black/15 font-semibold cursor-pointer disabled:opacity-40">« Anterior</button>
          <p className="text-[14px] opacity-90 truncate">{next ? `Después: ${next.name}` : 'Último'}</p>
          <button type="button" onClick={() => goTo(index + 1)} className="min-h-12 rounded-xl bg-black/15 font-semibold cursor-pointer">Saltar »</button>
        </div>
      )}
      {finished && <div className="p-4"><button type="button" onClick={onClose} className="w-full min-h-14 rounded-2xl bg-white text-ink text-lg font-bold cursor-pointer">Volver a la rutina</button></div>}
    </div>
  )
}
