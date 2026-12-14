// Temporizador por intervalos de un bloque: convierte "N ejercicios × S segundos × V vueltas" en pasos.

export type TimerConfig = { work: number; rest: number; rounds: number }
export type TimerStep = { kind: 'prepare' | 'work' | 'rest'; name: string; seconds: number; round: number }

export const PREPARE_SECONDS = 5

/** Preparar → (trabajo, descanso) por ejercicio y vuelta. El descanso lleva el nombre de lo que sigue; no hay descanso al final. */
export function buildSteps(names: string[], { work, rest, rounds }: TimerConfig): TimerStep[] {
  if (names.length === 0) return []
  const steps: TimerStep[] = [{ kind: 'prepare', name: names[0], seconds: PREPARE_SECONDS, round: 1 }]
  for (let round = 1; round <= rounds; round++) {
    names.forEach((name, i) => {
      steps.push({ kind: 'work', name, seconds: work, round })
      const last = round === rounds && i === names.length - 1
      if (rest > 0 && !last) {
        const nextIsNewRound = i === names.length - 1
        steps.push({ kind: 'rest', name: names[nextIsNewRound ? 0 : i + 1], seconds: rest, round: nextIsNewRound ? round + 1 : round })
      }
    })
  }
  return steps
}

export function totalSeconds(steps: TimerStep[]): number {
  return steps.reduce((sum, s) => sum + s.seconds, 0)
}

/** 75 → "1:15" */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** "15 s × 3 vueltas" (+ descanso si hay) */
export function timerSummary(b: { timer_work_sec: number | null; timer_rest_sec: number; timer_rounds: number | null }): string | null {
  if (b.timer_work_sec == null || b.timer_rounds == null) return null
  return `${b.timer_work_sec} s × ${b.timer_rounds} ${b.timer_rounds === 1 ? 'vuelta' : 'vueltas'}${b.timer_rest_sec ? ` · ${b.timer_rest_sec} s descanso` : ''}`
}
