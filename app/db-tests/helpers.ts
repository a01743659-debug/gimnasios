import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = process.env.SB_URL!
const anon = process.env.SB_ANON!
export const service = createClient(url, process.env.SB_SERVICE!, { auth: { persistSession: false } })

let n = 0
const run = Date.now().toString(36)

export type TestUser = { id: string; email: string; client: SupabaseClient }

/** Crea un usuario real y devuelve un cliente con su sesión (token real, RLS real). */
export async function newUser(label: string): Promise<TestUser> {
  const email = `${label}-${run}-${n++}@test.local`
  const password = 'Prueba-123456'
  const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: label, role: 'admin' } })
  if (error) throw error
  const client = createClient(url, anon, { auth: { persistSession: false } })
  const { error: e2 } = await client.auth.signInWithPassword({ email, password })
  if (e2) throw e2
  return { id: data.user.id, email, client }
}

/** El primer administrador se crea a mano con SQL (L11); aquí lo simulamos con la llave de servicio. */
export async function newAdmin(): Promise<TestUser> {
  const u = await newUser('admin')
  const { error } = await service.from('profiles').update({ role: 'admin' }).eq('id', u.id)
  if (error) throw error
  return u
}

export async function rpc<T = unknown>(u: TestUser, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await u.client.rpc(fn, args)
  if (error) throw new Error(`${fn}: ${error.message}`)
  const refused = refusal(data)
  if (refused) throw new Error(`${fn}: ${refused}`)
  return data as T
}

export async function rpcError(u: TestUser, fn: string, args: Record<string, unknown> = {}): Promise<string> {
  const { data, error } = await u.client.rpc(fn, args)
  if (error) return error.message
  const refused = refusal(data)
  if (refused) return refused
  throw new Error(`${fn} debía fallar y no falló`)
}

/**
 * redeem_code responde {ok:false, error} en vez de lanzar un error: si lanzara, Postgres
 * desharía también el registro del intento fallido y el freno de 5 intentos nunca contaría.
 */
function refusal(data: unknown): string | null {
  if (data && typeof data === 'object' && (data as { ok?: unknown }).ok === false) {
    return String((data as { error?: unknown }).error ?? 'rechazado')
  }
  return null
}

/** Arma un equipo completo: admin, head coach, coach con alumnos en A y B. */
export async function buildTeam(name = 'Equipo') {
  const admin = await newAdmin()
  const t = await rpc<{ team_id: string; head_code: string }>(admin, 'create_team', { p_name: name })
  const head = await newUser('head')
  await rpc(head, 'redeem_code', { p_code: t.head_code })
  const coachCode = await rpc<string>(head, 'create_staff_invite', {})
  const coach = await newUser('coach')
  await rpc(coach, 'redeem_code', { p_code: coachCode })
  const codes = await groupCodes(coach)
  const studentA = await newUser('alumnoA')
  await rpc(studentA, 'redeem_code', { p_code: codes.A })
  const studentB = await newUser('alumnoB')
  await rpc(studentB, 'redeem_code', { p_code: codes.B })
  return { admin, teamId: t.team_id, head, coach, codes, studentA, studentB }
}

export async function groupCodes(coach: TestUser): Promise<Record<'A' | 'B' | 'C', string>> {
  const { data, error } = await coach.client.from('group_codes').select('group_code, code')
  if (error) throw error
  return Object.fromEntries(data.map((r) => [r.group_code, r.code])) as Record<'A' | 'B' | 'C', string>
}

/** "Hoy" en Ciudad de México, calculado fuera de la base para comparar (no copia la lógica SQL). */
export function todayMx(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(d)
}

export async function makeDay(coach: TestUser, group: 'A' | 'B' | 'C', day: string) {
  const ex = await coach.client.from('exercises').insert({ name: 'Sentadilla', measure: 'weight_reps' }).select('id').single()
  if (ex.error) throw ex.error
  const rd = await coach.client.from('routine_days').insert({ group_code: group, day, title: 'Inferior' }).select('id').single()
  if (rd.error) throw rd.error
  const bl = await coach.client.from('routine_blocks').insert({ routine_day_id: rd.data.id, name: 'Principal', position: 0 }).select('id').single()
  if (bl.error) throw bl.error
  const it = await coach.client.from('routine_items').insert({ block_id: bl.data.id, exercise_id: ex.data.id, position: 0, sets: 3, reps: '8' }).select('id').single()
  if (it.error) throw it.error
  return { dayId: rd.data.id as string, blockId: bl.data.id as string, itemId: it.data.id as string, exerciseId: ex.data.id as string }
}
