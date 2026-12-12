// Copia local de lo último que se cargó (perfil y rutina de hoy), para abrir la app sin señal
// en modo solo lectura (plan D1). Si el almacenamiento falla o está lleno, simplemente no se guarda.
const PREFIX = 'rutinas:'

export function remember(key: string, value: unknown) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)) } catch { /* sin espacio o modo privado */ }
}

export function recall<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch { return null }
}

export function forget(key: string) {
  try { localStorage.removeItem(PREFIX + key) } catch { /* nada */ }
}

/** ¿El error es por falta de conexión (y no porque el servidor dijo que no)? */
export function isOffline(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  const msg = e instanceof Error ? e.message : String(e)
  return /sin conexión|failed to fetch|network|load failed/i.test(msg)
}

/** Al cerrar sesión se borra todo lo guardado en el celular (puede ser un teléfono compartido). */
export async function forgetAll() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k)
  } catch { /* nada */ }
  try { if (typeof caches !== 'undefined') await caches.delete(VIDEO_CACHE) } catch { /* nada */ }
}

export const VIDEO_CACHE = 'rutinas-videos-v1'
