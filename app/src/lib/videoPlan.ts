const MB = 1024 * 1024

/** Límites de video acordados en el plan (D4, D13, L8). */
export const VIDEO_LIMITS = {
  /** Duración máxima de un video que se comprime en el celular. */
  maxSecondsCompressed: 60,
  /** Si el navegador no puede comprimir, se sube el original solo si es corto y ligero. */
  maxSecondsOriginal: 30,
  maxBytesOriginal: 15 * MB,
  /** Tope duro del bucket en Supabase (también se configura allí). */
  bucketMaxBytes: 20 * MB,
} as const

export type VideoPlan =
  | { kind: 'compress' }
  | { kind: 'upload_original' }
  | { kind: 'reject'; reason: 'too_long' | 'too_big' | 'unreadable' }

export function planVideo(input: { bytes: number; seconds: number; canCompress: boolean }): VideoPlan {
  const { bytes, seconds, canCompress } = input
  if (!Number.isFinite(seconds) || seconds <= 0) return { kind: 'reject', reason: 'unreadable' }
  if (canCompress) {
    return seconds <= VIDEO_LIMITS.maxSecondsCompressed ? { kind: 'compress' } : { kind: 'reject', reason: 'too_long' }
  }
  if (seconds > VIDEO_LIMITS.maxSecondsOriginal) return { kind: 'reject', reason: 'too_long' }
  if (bytes > VIDEO_LIMITS.maxBytesOriginal) return { kind: 'reject', reason: 'too_big' }
  return { kind: 'upload_original' }
}

export const VIDEO_REJECT_MESSAGES: Record<'too_long' | 'too_big' | 'unreadable', string> = {
  too_long: 'El video es muy largo. Graba un clip más corto (máximo 60 segundos, o 30 si tu celular no puede comprimirlo).',
  too_big: 'El video pesa demasiado para subirlo sin comprimir (máximo 15 MB). Graba un clip más corto.',
  unreadable: 'No pudimos leer este video. Prueba con otro archivo.',
}
