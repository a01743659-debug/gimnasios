// Cuenta
import { forgetAll } from '../offline'
import { supabase } from '../supabase'
import type { Profile } from '../types'
import { check, ok, site } from './core'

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

/** Cierra la sesión en ESTE aparato aunque no haya señal (un celular puede ser compartido). */
export async function signOut() {
  await forgetAll()
  await supabase.auth.signOut({ scope: 'local' })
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
  await supabase.auth.signOut({ scope: 'local' })
}
