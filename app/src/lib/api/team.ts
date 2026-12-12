// Equipo (admin y head coach)
import { supabase } from '../supabase'
import type { Role } from '../types'
import { check } from './core'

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
