// Alumno: rutina de hoy, marcas, pesos e historial
import { supabase } from '../supabase'
import type { Group } from '../types'
import { check } from './core'
import { fetchDayTree, getDay, type DayFull } from './planner'

export type SetValues = { weight_kg: number | null; reps: number | null; duration_sec: number | null; distance_m: number | null }
export type SetLog = SetValues & { routine_item_id: string; set_number: number }
export type SessionState = { id: string; completed_at: string | null; checked: string[]; sets: SetLog[] }

/** La fecha de hoy en la zona horaria del equipo (la decide la base). */
export async function teamToday(): Promise<string> {
  return check(await supabase.rpc('team_today')) as string
}

/** La rutina de una fecha para el grupo del alumno (la seguridad por filas filtra coach y grupo). */
export async function getMyDay(date: string): Promise<DayFull | null> {
  const r = check(await supabase.from('routine_days').select('id').eq('day', date).maybeSingle()) as { id: string } | null
  return r ? getDay(r.id) : null
}

const SET_COLS = 'routine_item_id, set_number, weight_kg, reps, duration_sec, distance_m'

/** La sesión del alumno para ese día, si ya empezó. */
export async function getMySession(dayId: string, studentId: string): Promise<SessionState | null> {
  const s = check(await supabase.from('workout_sessions')
    .select(`id, completed_at, checks:item_checks(routine_item_id), sets:set_logs(${SET_COLS})`)
    .eq('routine_day_id', dayId).eq('student_id', studentId).maybeSingle()) as
    { id: string; completed_at: string | null; checks: { routine_item_id: string }[]; sets: SetLog[] } | null
  if (!s) return null
  return { id: s.id, completed_at: s.completed_at, checked: s.checks.map((c) => c.routine_item_id), sets: s.sets.map(numSet) }
}

/** Empieza la sesión (si otra pestaña ya la creó, devuelve esa). */
export async function startSession(dayId: string, studentId: string): Promise<string> {
  const r = await supabase.from('workout_sessions').insert({ routine_day_id: dayId }).select('id').single()
  if (r.error?.code === '23505') {
    return (check(await supabase.from('workout_sessions').select('id').eq('routine_day_id', dayId).eq('student_id', studentId).single()) as { id: string }).id
  }
  return (check(r) as { id: string }).id
}

export async function setItemChecked(sessionId: string, itemId: string, done: boolean) {
  if (done) check(await supabase.from('item_checks').upsert({ session_id: sessionId, routine_item_id: itemId }, { ignoreDuplicates: true }))
  else check(await supabase.from('item_checks').delete().eq('session_id', sessionId).eq('routine_item_id', itemId))
}

/** Guarda una serie; si quedó vacía, la borra. */
export async function saveSet(sessionId: string, itemId: string, setNumber: number, v: SetValues) {
  const empty = Object.values(v).every((x) => x === null)
  if (empty) {
    check(await supabase.from('set_logs').delete().eq('session_id', sessionId).eq('routine_item_id', itemId).eq('set_number', setNumber))
    return
  }
  check(await supabase.from('set_logs').upsert(
    { session_id: sessionId, routine_item_id: itemId, set_number: setNumber, ...v },
    { onConflict: 'session_id,routine_item_id,set_number' },
  ))
}

export async function completeSession(sessionId: string) {
  check(await supabase.from('workout_sessions').update({ completed_at: new Date().toISOString() }).eq('id', sessionId))
}

const numSet = (s: SetLog): SetLog => ({ ...s, weight_kg: s.weight_kg === null ? null : Number(s.weight_kg) })

/** Las series de la última vez que el alumno hizo cada ejercicio (sin contar la sesión actual). */
export async function lastTimeByExercise(studentId: string, exerciseIds: string[], exceptSession?: string): Promise<Record<string, SetLog[]>> {
  if (!exerciseIds.length) return {}
  let q = supabase.from('set_logs')
    .select(`${SET_COLS}, session_id, logged_at, item:routine_items!inner(exercise_id), session:workout_sessions!inner(student_id)`)
    .in('item.exercise_id', exerciseIds).eq('session.student_id', studentId)
    .order('logged_at', { ascending: false }).limit(300)
  if (exceptSession) q = q.neq('session_id', exceptSession)
  const rows = check(await q) as unknown as (SetLog & { session_id: string; item: { exercise_id: string } })[]
  const out: Record<string, SetLog[]> = {}
  const sessionOf: Record<string, string> = {}
  for (const r of rows) {
    const ex = r.item.exercise_id
    sessionOf[ex] ??= r.session_id
    if (sessionOf[ex] !== r.session_id) continue
    ;(out[ex] ??= []).push(numSet(r))
  }
  for (const k in out) out[k].sort((a, b) => a.set_number - b.set_number)
  return out
}

export type SessionSummary = { id: string; started_at: string; completed_at: string | null; day: string; title: string; group_code: Group; checked: number; sets: number }

/** Sesiones de un alumno, de la más reciente a la más vieja (el coach también puede pedirlas). */
export async function listSessions(studentId: string, limit = 60): Promise<SessionSummary[]> {
  const rows = check(await supabase.from('workout_sessions')
    .select('id, started_at, completed_at, routine_days!inner(day, title, group_code), item_checks(count), set_logs(count)')
    .eq('student_id', studentId).order('started_at', { ascending: false }).limit(limit)) as unknown as
    { id: string; started_at: string; completed_at: string | null; routine_days: { day: string; title: string; group_code: Group }; item_checks: { count: number }[]; set_logs: { count: number }[] }[]
  return rows.map((r) => ({
    id: r.id, started_at: r.started_at, completed_at: r.completed_at, day: r.routine_days.day, title: r.routine_days.title,
    group_code: r.routine_days.group_code, checked: r.item_checks[0]?.count ?? 0, sets: r.set_logs[0]?.count ?? 0,
  })).sort((a, b) => b.day.localeCompare(a.day))
}

export type SessionDetail = { session: SessionState & { student_id: string }; day: DayFull }

/** Una sesión con su día completo: incluye ejercicios archivados si el alumno los registró. */
export async function getSessionDetail(sessionId: string): Promise<SessionDetail | null> {
  const s = check(await supabase.from('workout_sessions')
    .select(`id, student_id, completed_at, routine_day_id, checks:item_checks(routine_item_id), sets:set_logs(${SET_COLS})`)
    .eq('id', sessionId).maybeSingle()) as
    { id: string; student_id: string; completed_at: string | null; routine_day_id: string; checks: { routine_item_id: string }[]; sets: SetLog[] } | null
  if (!s) return null
  const used = new Set([...s.checks.map((c) => c.routine_item_id), ...s.sets.map((x) => x.routine_item_id)])
  const day = await fetchDayTree(s.routine_day_id, (i) => !i.archived || used.has(i.id))
  if (!day) return null
  return {
    session: { id: s.id, student_id: s.student_id, completed_at: s.completed_at, checked: s.checks.map((c) => c.routine_item_id), sets: s.sets.map(numSet) },
    day,
  }
}
