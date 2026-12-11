import type { PendingReason, Profile } from './types'

/** Limpia lo que la persona escribió: "g ab2c d3ef" → "G-AB2C-D3EF". */
export function cleanCode(raw: string): string {
  const compact = raw.toUpperCase().replace(/[\s-]/g, '')
  if (/^[EG][A-Z0-9]{8}$/.test(compact)) {
    return `${compact[0]}-${compact.slice(1, 5)}-${compact.slice(5)}`
  }
  return raw.trim().toUpperCase()
}

/** Pantalla de inicio según el rol que dice la base de datos. */
export function homeFor(p: Profile): string {
  if (!p.active) return '/sin-acceso'
  switch (p.role) {
    case 'student': return '/hoy'
    case 'coach':
    case 'head_coach': return '/semana'
    case 'admin': return '/admin'
    default: return '/unirme'
  }
}

export function pendingMessage(reason: PendingReason): string | null {
  if (reason === 'removed') return 'Tu coach te quitó de su grupo. Si fue un error, pídele que te vuelva a admitir y un código nuevo.'
  if (reason === 'coach_inactive') return 'Tu coach ya no está activo en la app. Pide un código a tu nuevo coach.'
  return null
}
