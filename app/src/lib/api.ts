// Una función por operación: las pantallas no hablan con Supabase directamente,
// así las pruebas pueden reemplazar solo esta capa.
import { forgetAll } from './offline'
import { supabase } from './supabase'
import type { Group, Measure, Profile, Role } from './types'

export class AppError extends Error {}

/** Traduce errores técnicos a mensajes que una persona entiende. */
export function friendly(e: unknown): string {
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e)
  if (/failed to fetch|network|load failed/i.test(msg)) return 'Sin conexión. Revisa tu internet e inténtalo de nuevo.'
  if (/invalid login credentials/i.test(msg)) return 'Correo o contraseña incorrectos.'
  if (/already registered|already been registered/i.test(msg)) return 'Ya existe una cuenta con ese correo. Entra o recupera tu contraseña.'
  if (/password should be at least|weak password/i.test(msg)) return 'La contraseña debe tener al menos 8 caracteres.'
  if (/rate limit|too many/i.test(msg)) return 'Demasiados intentos. Espera unos minutos.'
  return msg
}

function check<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw new AppError(friendly(r.error))
  return r.data
}

/** Para respuestas de Auth, donde solo importa si hubo error. */
function ok(r: { error: unknown }): void {
  if (r.error) throw new AppError(friendly(r.error))
}

const site = () => window.location.origin

// ───────── Cuenta ─────────
export async function signIn(email: string, password: string) {
  ok(await supabase.auth.signInWithPassword({ email: email.trim(), password }))
}

export async function signUp(fullName: string, email: string, password: string) {
  ok(await supabase.auth.signUp({
    email: email.trim(), password,
    options: { data: { full_name: fullName.trim() }, emailRedirectTo: `${site()}/` },
  }))
}

export async function requestPasswordReset(email: string) {
  ok(await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${site()}/nueva-contrasena` }))
}

export async function setNewPassword(password: string) {
  ok(await supabase.auth.updateUser({ password }))
}

export async function signOut() {
  await forgetAll()
  await supabase.auth.signOut()
}

export async function getProfile(id: string): Promise<Profile | null> {
  return check(await supabase.from('profiles')
    .select('id, full_name, role, team_id, coach_id, group_code, active, pending_reason')
    .eq('id', id).maybeSingle()) as Profile | null
}

export async function updateMyName(id: string, fullName: string) {
  check(await supabase.from('profiles').update({ full_name: fullName.trim() }).eq('id', id))
}

export async function deleteMyAccount() {
  check(await supabase.rpc('delete_my_account'))
  await forgetAll()
  await supabase.auth.signOut()
}

// ───────── Códigos ─────────
export type RedeemResult = { ok: true; role: Role; group?: Group } | { ok: false; error: string }

export async function redeemCode(code: string): Promise<RedeemResult> {
  return check(await supabase.rpc('redeem_code', { p_code: code })) as RedeemResult
}

export async function getPersonName(id: string, fallback = 'tu coach'): Promise<string> {
  const row = check(await supabase.from('profiles').select('full_name').eq('id', id).maybeSingle())
  return row?.full_name || fallback
}

export async function getMyGroupCodes(): Promise<Partial<Record<Group, string>>> {
  const rows = check(await supabase.from('group_codes').select('group_code, code')) ?? []
  return Object.fromEntries(rows.map((r) => [r.group_code, r.code]))
}

export async function rotateGroupCode(group: Group): Promise<string> {
  return check(await supabase.rpc('rotate_group_code', { p_group: group })) as string
}

// ───────── Equipo (admin y head coach) ─────────
export type Team = { id: string; name: string; timezone: string }
export type Invite = { code: string; team_id: string; role: Role; expires_at: string; used_by: string | null; revoked: boolean }
export type StaffMember = { id: string; full_name: string; role: Role; active: boolean }

export async function listTeams(): Promise<Team[]> {
  return check(await supabase.from('teams').select('id, name, timezone').order('created_at')) ?? []
}

export async function createTeam(name: string): Promise<{ team_id: string; head_code: string }> {
  return check(await supabase.rpc('create_team', { p_name: name.trim() })) as { team_id: string; head_code: string }
}

export async function createStaffInvite(role: 'coach' | 'head_coach', teamId?: string): Promise<string> {
  return check(await supabase.rpc('create_staff_invite', { p_role: role, p_team: teamId ?? null })) as string
}

export async function listOpenInvites(teamId: string): Promise<Invite[]> {
  const rows = check(await supabase.from('staff_invites')
    .select('code, team_id, role, expires_at, used_by, revoked')
    .eq('team_id', teamId).is('used_by', null).eq('revoked', false)
    .gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false })) ?? []
  return rows as Invite[]
}

export async function revokeInvite(code: string) {
  check(await supabase.rpc('revoke_staff_invite', { p_code: code }))
}

export async function listStaff(teamId: string): Promise<StaffMember[]> {
  const rows = check(await supabase.from('profiles').select('id, full_name, role, active')
    .eq('team_id', teamId).in('role', ['coach', 'head_coach']).order('full_name')) ?? []
  return rows as StaffMember[]
}

export async function setCoachActive(id: string, active: boolean) {
  check(await supabase.rpc('set_coach_active', { p_coach: id, p_active: active }))
}

// ───────── Banco de ejercicios ─────────
export type Exercise = {
  id: string; name: string; measure: Measure; notes: string
  video_path: string | null; video_bytes: number | null; archived: boolean
}
const EXERCISE_COLS = 'id, name, measure, notes, video_path, video_bytes, archived'
export const VIDEO_BUCKET = 'exercise-videos'
/** Tope por coach; el mismo número vive en attach_exercise_video (migración). */
export const VIDEO_QUOTA_BYTES = 300 * 1024 * 1024

export async function listExercises(): Promise<Exercise[]> {
  return (check(await supabase.from('exercises').select(EXERCISE_COLS).order('name')) ?? []) as Exercise[]
}

export async function createExercise(e: { name: string; measure: Measure; notes: string }): Promise<Exercise> {
  return check(await supabase.from('exercises')
    .insert({ name: e.name.trim(), measure: e.measure, notes: e.notes.trim() })
    .select(EXERCISE_COLS).single()) as Exercise
}

export async function updateExercise(id: string, patch: Partial<Pick<Exercise, 'name' | 'measure' | 'notes' | 'archived'>>) {
  check(await supabase.from('exercises').update(patch).eq('id', id))
}

export async function myVideoUsage(): Promise<number> {
  return Number(check(await supabase.rpc('my_video_usage')) ?? 0)
}

/**
 * Sube el video ya preparado, lo liga al ejercicio (el servidor mide el tamaño real y
 * aplica el tope) y borra el anterior. Si el servidor lo rechaza, borra lo que se subió.
 */
export async function setExerciseVideo(coachId: string, exerciseId: string, blob: Blob) {
  const ext = blob.type === 'video/quicktime' ? 'mov' : blob.type === 'video/webm' ? 'webm' : 'mp4'
  const path = `${coachId}/${exerciseId}-${Date.now()}.${ext}`
  const up = await supabase.storage.from(VIDEO_BUCKET).upload(path, blob, { contentType: blob.type || 'video/mp4', cacheControl: '31536000' })
  if (up.error) throw new AppError(/exceeded|too large|payload/i.test(up.error.message) ? 'El video pesa demasiado (máximo 20 MB).' : friendly(up.error))
  const attached = await supabase.rpc('attach_exercise_video', { p_exercise: exerciseId, p_path: path })
  if (attached.error) {
    await supabase.storage.from(VIDEO_BUCKET).remove([path])
    throw new AppError(friendly(attached.error))
  }
  const old = (attached.data as { old_path: string | null }).old_path
  if (old) await supabase.storage.from(VIDEO_BUCKET).remove([old])
}

/** Enlace temporal (1 h) para reproducir un video privado. */
export async function videoUrl(path: string): Promise<string> {
  const r = await supabase.storage.from(VIDEO_BUCKET).createSignedUrl(path, 3600)
  if (r.error) throw new AppError(friendly(r.error))
  return r.data.signedUrl
}

// ───────── Planeador (días, bloques y ejercicios de cada día) ─────────
export type DaySummary = { id: string; day: string; title: string; blocks: { name: string; count: number }[] }
export type DayItem = {
  id: string; block_id: string; exercise_id: string; position: number; sets: number | null
  reps: string; rest_sec: number | null; notes: string; archived: boolean
  exercise: { name: string; measure: Measure; video_path: string | null; notes: string }
}
export type DayBlock = { id: string; name: string; position: number; items: DayItem[] }
export type DayFull = { id: string; coach_id: string; group_code: Group; day: string; title: string; notes: string; blocks: DayBlock[] }

export const DEFAULT_BLOCKS = ['Calentamiento', 'Principal', 'Cierre']

type RawDay = { id: string; day: string; title: string; routine_blocks: { name: string; position: number; routine_items: { archived: boolean }[] }[] }

/** Los días con rutina de un grupo entre dos fechas (incluidas), con el resumen de bloques. */
export async function listDays(group: Group, from: string, to: string): Promise<DaySummary[]> {
  const rows = (check(await supabase.from('routine_days')
    .select('id, day, title, routine_blocks(name, position, routine_items(archived))')
    .eq('group_code', group).gte('day', from).lte('day', to).order('day')) ?? []) as RawDay[]
  return rows.map((d) => ({
    id: d.id, day: d.day, title: d.title,
    blocks: [...d.routine_blocks].sort((a, b) => a.position - b.position)
      .map((b) => ({ name: b.name, count: b.routine_items.filter((i) => !i.archived).length })),
  }))
}

/** Días del coach para elegir de cuál copiar (los más recientes primero). */
export async function listRecentDays(limit = 60): Promise<{ id: string; day: string; title: string; group_code: Group }[]> {
  return (check(await supabase.from('routine_days').select('id, day, title, group_code')
    .order('day', { ascending: false }).limit(limit)) ?? []) as { id: string; day: string; title: string; group_code: Group }[]
}

export async function createDay(group: Group, day: string): Promise<string> {
  const d = check(await supabase.from('routine_days').insert({ group_code: group, day, title: '' }).select('id').single()) as { id: string }
  check(await supabase.from('routine_blocks').insert(DEFAULT_BLOCKS.map((name, position) => ({ routine_day_id: d.id, name, position }))))
  return d.id
}

const ITEM_COLS = 'id, block_id, exercise_id, position, sets, reps, rest_sec, notes, archived, exercise:exercises(name, measure, video_path, notes)'

export async function getDay(id: string): Promise<DayFull | null> {
  const d = check(await supabase.from('routine_days')
    .select(`id, coach_id, group_code, day, title, notes, blocks:routine_blocks(id, name, position, items:routine_items(${ITEM_COLS}))`)
    .eq('id', id).maybeSingle()) as unknown as DayFull | null
  if (!d) return null
  d.blocks.sort((a, b) => a.position - b.position)
  for (const b of d.blocks) b.items = b.items.filter((i) => !i.archived).sort((x, y) => x.position - y.position)
  return d
}

export async function updateDay(id: string, patch: { title?: string; notes?: string }) {
  check(await supabase.from('routine_days').update(patch).eq('id', id))
}

export async function deleteDay(id: string) {
  const r = await supabase.from('routine_days').delete().eq('id', id)
  if (r.error?.code === '23503') throw new AppError('Algún alumno ya registró este día, así que no se puede borrar. Puedes cambiar sus ejercicios.')
  check(r)
}

export async function addBlock(dayId: string, name: string, position: number): Promise<DayBlock> {
  const b = check(await supabase.from('routine_blocks').insert({ routine_day_id: dayId, name: name.trim(), position }).select('id, name, position').single()) as { id: string; name: string; position: number }
  return { ...b, items: [] }
}

export async function renameBlock(id: string, name: string) {
  check(await supabase.from('routine_blocks').update({ name: name.trim() }).eq('id', id))
}

export async function deleteBlock(id: string) {
  const r = await supabase.from('routine_blocks').delete().eq('id', id)
  if (r.error?.code === '23503') throw new AppError('Algún alumno ya registró ejercicios de este bloque. Quita los ejercicios uno por uno.')
  check(r)
}

export async function addItem(blockId: string, exerciseId: string, position: number): Promise<DayItem> {
  return check(await supabase.from('routine_items')
    .insert({ block_id: blockId, exercise_id: exerciseId, position, sets: 3, reps: '' })
    .select(ITEM_COLS).single()) as unknown as DayItem
}

export async function updateItem(id: string, patch: Partial<Pick<DayItem, 'sets' | 'reps' | 'rest_sec' | 'notes' | 'position'>>) {
  check(await supabase.from('routine_items').update(patch).eq('id', id))
}

/** Quita un ejercicio del día. Si ya tiene registros de alumnos, se archiva para no perder su historial. */
export async function removeItem(id: string) {
  const r = await supabase.from('routine_items').delete().eq('id', id)
  if (r.error?.code === '23503') { check(await supabase.from('routine_items').update({ archived: true }).eq('id', id)); return }
  check(r)
}

export async function copyDay(dayId: string, toDay: string, toGroup: Group): Promise<string> {
  return check(await supabase.rpc('copy_day', { p_day_id: dayId, p_to_day: toDay, p_to_group: toGroup })) as string
}

export async function copyWeek(group: Group, fromMonday: string, toMonday: string, toGroup: Group): Promise<number> {
  return check(await supabase.rpc('copy_week', { p_group: group, p_from_monday: fromMonday, p_to_monday: toMonday, p_to_group: toGroup })) as number
}

// ───────── Alumno: rutina de hoy, marcas, pesos e historial ─────────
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
  const day = check(await supabase.from('routine_days')
    .select(`id, coach_id, group_code, day, title, notes, blocks:routine_blocks(id, name, position, items:routine_items(${ITEM_COLS}))`)
    .eq('id', s.routine_day_id).maybeSingle()) as unknown as DayFull | null
  if (!day) return null
  const used = new Set([...s.checks.map((c) => c.routine_item_id), ...s.sets.map((x) => x.routine_item_id)])
  day.blocks.sort((a, b) => a.position - b.position)
  for (const b of day.blocks) b.items = b.items.filter((i) => !i.archived || used.has(i.id)).sort((x, y) => x.position - y.position)
  return {
    session: { id: s.id, student_id: s.student_id, completed_at: s.completed_at, checked: s.checks.map((c) => c.routine_item_id), sets: s.sets.map(numSet) },
    day,
  }
}

// ───────── Coach: sus alumnos ─────────
export type Student = { id: string; full_name: string; group_code: Group }
export type TodayStatus = { student_id: string; completed_at: string | null }
export type RemovedStudent = { student_id: string; student_name: string; created_at: string }

export async function listMyStudents(coachId: string): Promise<Student[]> {
  return check(await supabase.from('profiles').select('id, full_name, group_code')
    .eq('coach_id', coachId).eq('role', 'student').order('full_name')) as Student[]
}

/** Quién de mis alumnos empezó o terminó la rutina de esa fecha. */
export async function sessionsOn(date: string): Promise<TodayStatus[]> {
  const rows = check(await supabase.from('workout_sessions')
    .select('student_id, completed_at, routine_days!inner(day)').eq('routine_days.day', date)) as unknown as TodayStatus[]
  return rows.map(({ student_id, completed_at }) => ({ student_id, completed_at }))
}

export async function listRemovedStudents(): Promise<RemovedStudent[]> {
  return check(await supabase.from('coach_blocks').select('student_id, student_name, created_at')
    .order('created_at', { ascending: false })) as RemovedStudent[]
}

export async function removeStudent(id: string) {
  check(await supabase.rpc('remove_student', { p_student: id }))
}

export async function readmitStudent(id: string) {
  check(await supabase.rpc('readmit_student', { p_student: id }))
}

export async function setStudentGroup(id: string, group: Group) {
  check(await supabase.rpc('set_student_group', { p_student: id, p_group: group }))
}
