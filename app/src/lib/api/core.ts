// Base de la capa de datos: errores entendibles y ayudantes para leer respuestas de Supabase.
export class AppError extends Error {}

/** Traduce errores técnicos a mensajes que una persona entiende. */
export function friendly(e: unknown): string {
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e)
  if (/failed to fetch|network|load failed/i.test(msg)) return 'Sin conexión. Revisa tu internet e inténtalo de nuevo.'
  if (/invalid login credentials/i.test(msg)) return 'Correo o contraseña incorrectos.'
  if (/already registered|already been registered/i.test(msg)) return 'Ya existe una cuenta con ese correo. Entra o recupera tu contraseña.'
  if (/password should be at least|weak password/i.test(msg)) return 'La contraseña debe tener al menos 8 caracteres.'
  if (/rate limit|too many/i.test(msg)) return 'Demasiados intentos. Espera unos minutos.'
  // Errores de la base que no deben llegar crudos a la pantalla.
  if (/violates check constraint/i.test(msg)) return 'Ese valor no es válido.'
  if (/value too long/i.test(msg)) return 'El texto es demasiado largo.'
  if (/duplicate key/i.test(msg)) return 'Eso ya existe. Recarga la página para ver lo más reciente.'
  if (/invalid input syntax for type uuid/i.test(msg)) return 'No encontramos eso. Revisa el enlace.'
  if (/row-level security|violates foreign key/i.test(msg)) return 'La rutina cambió o ya no tienes acceso a esto. Recarga la página.'
  return msg
}

export function check<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw new AppError(friendly(r.error))
  return r.data
}

/** Para respuestas de Auth, donde solo importa si hubo error. */
export function ok(r: { error: unknown }): void {
  if (r.error) throw new AppError(friendly(r.error))
}

export const site = () => window.location.origin
