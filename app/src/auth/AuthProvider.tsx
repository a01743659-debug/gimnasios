import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { friendly, getProfile } from '../lib/api'
import { forgetAll, isOffline, recall, remember } from '../lib/offline'
import { supabase } from '../lib/supabase'
import type { Profile } from '../lib/types'

type AuthState = {
  session: Session | null
  profile: Profile | null
  /** true mientras no sabemos si hay sesión o mientras se carga el perfil por primera vez */
  loading: boolean
  error: string | null
  /** true cuando la persona llegó desde el enlace de "recuperar contraseña" */
  recovering: boolean
  reload: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [recovering, setRecovering] = useState(false)

  useEffect(() => {
    supabase.auth.getSession()
      .then(({ data }) => setSession(data.session))
      .catch(() => setSession(null))
      .finally(() => setReady(true))
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      if (event === 'USER_UPDATED' || event === 'SIGNED_OUT') setRecovering(false)
      // La sesión puede cerrarse sola (token vencido, otra pestaña): se borra lo guardado en el celular.
      if (event === 'SIGNED_OUT') void forgetAll()
      setSession(s)
      setReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id ?? null
  const reload = useCallback(async () => {
    if (!userId) { setProfile(null); setLoadedFor(null); return }
    setError(null)
    try {
      const p = await getProfile(userId)
      setProfile(p)
      remember(`perfil:${userId}`, p)
    } catch (e) {
      // Sin señal: se usa el último perfil guardado para poder ver la rutina de hoy.
      const cached = isOffline(e) ? recall<Profile>(`perfil:${userId}`) : null
      if (cached) setProfile(cached); else setError(friendly(e))
    } finally {
      setLoadedFor(userId)
    }
  }, [userId])

  useEffect(() => { void reload() }, [reload])

  const loading = !ready || (userId !== null && loadedFor !== userId)
  return (
    <AuthContext.Provider value={{ session, profile: userId ? profile : null, loading, error, recovering, reload }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth fuera de AuthProvider')
  return ctx
}
