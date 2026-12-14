// Planeador (días, bloques y ejercicios de cada día)
import { supabase } from '../supabase'
import type { Group, Measure } from '../types'
import { AppError, check } from './core'

export type DaySummary = { id: string; day: string; title: string; blocks: { name: string; count: number }[] }
export type DayItem = {
  id: string; block_id: string; exercise_id: string; position: number; sets: number | null
  reps: string; rest_sec: number | null; notes: string; archived: boolean
  exercise: { name: string; measure: Measure; video_path: string | null; notes: string }
}
/** Temporizador del bloque: segundos de trabajo y descanso por ejercicio, y vueltas. Vacío = sin temporizador. */
export type BlockTimer = { timer_work_sec: number | null; timer_rest_sec: number; timer_rounds: number | null }
export type DayBlock = BlockTimer & { id: string; name: string; position: number; items: DayItem[] }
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
const DAY_TREE = `id, coach_id, group_code, day, title, notes, blocks:routine_blocks(id, name, position, timer_work_sec, timer_rest_sec, timer_rounds, items:routine_items(${ITEM_COLS}))`

/** Un día con sus bloques y ejercicios en orden; `keep` decide qué ejercicios archivados se muestran. */
export async function fetchDayTree(id: string, keep: (item: DayItem) => boolean): Promise<DayFull | null> {
  const d = check(await supabase.from('routine_days')
    .select(DAY_TREE)
    .eq('id', id).maybeSingle()) as unknown as DayFull | null
  if (!d) return null
  d.blocks.sort((a, b) => a.position - b.position)
  for (const b of d.blocks) b.items = b.items.filter(keep).sort((x, y) => x.position - y.position)
  return d
}

/** El día como lo edita el coach (sin ejercicios archivados). */
export async function getDay(id: string): Promise<DayFull | null> {
  return fetchDayTree(id, (i) => !i.archived)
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
  const b = check(await supabase.from('routine_blocks').insert({ routine_day_id: dayId, name: name.trim(), position }).select('id, name, position, timer_work_sec, timer_rest_sec, timer_rounds').single()) as Omit<DayBlock, 'items'>
  return { ...b, items: [] }
}

export async function renameBlock(id: string, name: string) {
  check(await supabase.from('routine_blocks').update({ name: name.trim() }).eq('id', id))
}

export async function setBlockTimer(id: string, timer: BlockTimer) {
  check(await supabase.from('routine_blocks').update(timer).eq('id', id))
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
