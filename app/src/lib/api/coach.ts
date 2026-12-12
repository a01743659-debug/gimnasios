// Coach: sus alumnos
import { supabase } from '../supabase'
import type { Group } from '../types'
import { check } from './core'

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
