import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

if (!url || !key) {
  // Falla visible en desarrollo; en producción las variables vienen de Cloudflare Pages.
  console.error('Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (ver docs/despliegue.md).')
}

export const supabase = createClient(url ?? 'http://localhost', key ?? 'falta-la-llave', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
