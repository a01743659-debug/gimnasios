// Códigos
import { supabase } from '../supabase'
import type { Group, Role } from '../types'
import { check } from './core'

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
