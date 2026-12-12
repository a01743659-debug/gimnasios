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

/** Etiquetas de los campos de una serie, según cómo se mide el ejercicio. */
export const SET_FIELDS: Record<Measure, string[]> = {
  weight_reps: ['Peso (kg)', 'Reps'],
  reps: ['Reps'],
  time: ['Segundos'],
  distance: ['Metros'],
}

/** Lo guardado en una serie, como texto para cada campo de SET_FIELDS. */
export function fieldTexts(measure: Measure, s: SetValues | undefined): [string, string] {
  if (!s) return ['', '']
  const t = (v: number | null) => (v === null || v === undefined ? '' : String(v))
  if (measure === 'weight_reps') return [t(s.weight_kg), t(s.reps)]
  return [t(measure === 'reps' ? s.reps : measure === 'time' ? s.duration_sec : s.distance_m), '']
}

/** Reps del objetivo del coach para prellenar la serie (solo si es un número, no "8-10" ni "al fallo"). */
export function targetReps(reps: string): string {
  const t = reps.trim()
  return /^\d{1,4}$/.test(t) ? t : ''
}

const WHOLE = { reps: ['las repeticiones', 'repeticiones', 1000], time: ['los segundos', 'segundos', 7200], distance: ['los metros', 'metros', 100000] } as const

function checkWhole(text: string, kind: keyof typeof WHOLE): string | null {
  const t = text.trim()
  if (!t) return null
  const [what, unit, max] = WHOLE[kind]
  if (!/^\d+$/.test(t)) return `Escribe ${what} como número entero, por ejemplo ${kind === 'reps' ? 8 : kind === 'time' ? 45 : 400}.`
  return Number(t) > max ? `Máximo ${max} ${unit}.` : null
}

/** Qué está mal en lo escrito en una serie (null si se puede guardar). Mismos límites que la base. */
export function checkSetInput(measure: Measure, first: string, second: string): string | null {
  if (measure !== 'weight_reps') return checkWhole(first, measure)
  const w = first.trim()
  if (w) {
    if (!/^\d+([.,]\d+)?$/.test(w)) return 'Escribe el peso solo con números, por ejemplo 42,5.'
    if (/[.,]\d{3,}$/.test(w)) return 'El peso lleva máximo dos decimales.'
    if (Number(w.replace(',', '.')) > 1000) return 'El peso máximo es 1000 kg.'
  }
  return checkWhole(second, 'reps')
}
