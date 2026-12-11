// Una función por operación: las pantallas no hablan con Supabase directamente,
// así las pruebas pueden reemplazar solo esta capa.
import { supabase } from './supabase'
import type { Group, Profile, Role } from './types'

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
  await supabase.auth.signOut()
}

// ───────── Códigos ─────────
export type RedeemResult = { ok: true; role: Role; group?: Group } | { ok: false; error: string }

export async function redeemCode(code: string): Promise<RedeemResult> {
  return check(await supabase.rpc('redeem_code', { p_code: code })) as RedeemResult
}

export async function getPersonName(id: string): Promise<string> {
  const row = check(await supabase.from('profiles').select('full_name').eq('id', id).maybeSingle())
  return row?.full_name || 'tu coach'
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
