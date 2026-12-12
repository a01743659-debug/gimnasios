// Cómo se leen y se escriben series y pesos en la rutina del alumno.
import type { SetLog, SetValues } from './api'
import type { Measure } from './types'

/** Lee lo que escribió el alumno ("42,5" o "42.5"). Vacío o inválido → null. */
export function parseAmount(text: string): number | null {
  const t = text.trim().replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 ? n : null
}

const fmt = (n: number) => String(Math.round(n * 100) / 100)

export function formatSet(measure: Measure, s: SetValues): string {
  if (measure === 'time') return s.duration_sec === null ? '' : `${s.duration_sec} s`
  if (measure === 'distance') return s.distance_m === null ? '' : `${s.distance_m} m`
  if (measure === 'weight_reps' && s.weight_kg !== null) return s.reps === null ? `${fmt(s.weight_kg)} kg` : `${fmt(s.weight_kg)} kg × ${s.reps}`
  return s.reps === null ? '' : `${s.reps} reps`
}

/** Resumen de la última vez: "40 kg × 10", "3 × 40 kg × 10" o "40 kg × 10, 45 kg × 8". */
export function formatLast(measure: Measure, sets: SetLog[]): string {
  const parts = sets.map((s) => formatSet(measure, s)).filter(Boolean)
  if (!parts.length) return ''
  if (parts.length > 1 && parts.every((p) => p === parts[0])) return `${parts.length} × ${parts[0]}`
  return parts.join(', ')
}

/** La indicación del coach: "3 series × 10 · descanso 90 s". */
export function prescription(i: { sets: number | null; reps: string; rest_sec: number | null }): string {
  const main = [i.sets ? `${i.sets} series` : '', i.reps.trim()].filter(Boolean).join(' × ')
  return [main, i.rest_sec ? `descanso ${i.rest_sec} s` : ''].filter(Boolean).join(' · ')
}

/** Convierte los dos campos de una serie en lo que se guarda, según la forma de medir. */
export function toSetValues(measure: Measure, first: string, second: string): SetValues {
  const a = parseAmount(first)
  const whole = (n: number | null) => (n === null ? null : Math.round(n))
  const v: SetValues = { weight_kg: null, reps: null, duration_sec: null, distance_m: null }
  if (measure === 'weight_reps') { v.weight_kg = a; v.reps = whole(parseAmount(second)) }
  else if (measure === 'reps') v.reps = whole(a)
  else if (measure === 'time') v.duration_sec = whole(a)
  else v.distance_m = whole(a)
  return v
}
