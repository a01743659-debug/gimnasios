// Banco de ejercicios
import { supabase } from '../supabase'
import type { Measure } from '../types'
import { AppError, check, friendly } from './core'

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
  const r = await supabase.storage.from(VIDEO_BUCKET).createSignedUrl(path, 600)
  if (r.error) throw new AppError(friendly(r.error))
  return r.data.signedUrl
}
