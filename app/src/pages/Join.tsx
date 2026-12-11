import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { cleanCode, homeFor, pendingMessage } from '../lib/access'
import { friendly, getPersonName, getProfile, redeemCode } from '../lib/api'
import type { Group, Profile } from '../lib/types'
import { Alert, Button, Card, Field, GroupPill } from '../ui/ui'

type Joined = { profile: Profile; coachName?: string; group?: Group }

/** "Unirme con código": la persona sin grupo escribe el código que le dio su coach. */
export default function Join() {
  const { profile, reload } = useAuth()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [joined, setJoined] = useState<Joined | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = cleanCode(code)
    if (!clean) { setError('Escribe el código que te mandó tu coach.'); return }
    setBusy(true)
    setError(null)
    try {
      const r = await redeemCode(clean)
      if (!r.ok) { setError(r.error); return }
      const fresh = await getProfile(profile!.id)
      if (!fresh) throw new Error('No pudimos leer tu cuenta. Recarga la página.')
      const coachName = fresh.coach_id ? await getPersonName(fresh.coach_id) : undefined
      setJoined({ profile: fresh, coachName, group: fresh.group_code ?? undefined })
    } catch (err) {
      setError(friendly(err))
    } finally {
      setBusy(false)
    }
  }

  async function goHome() {
    await reload()
    navigate(homeFor(joined!.profile), { replace: true })
  }

  if (joined) {
    const isStaff = joined.profile.role !== 'student'
    return (
      <Shell>
        <h1 className="font-display text-3xl font-bold">¡Listo!</h1>
        {isStaff ? (
          <p className="text-[17px]">Ya eres parte del equipo como {joined.profile.role === 'head_coach' ? 'head coach' : 'coach'}.</p>
        ) : (
          <Card className="flex flex-col gap-2">
            <p className="text-[17px] font-semibold">Te uniste a {joined.coachName}</p>
            {joined.group && <div><GroupPill group={joined.group} /></div>}
          </Card>
        )}
        <Button onClick={goHome}>{isStaff ? 'Ir a mi semana' : 'Ver mi rutina'}</Button>
      </Shell>
    )
  }

  const reason = pendingMessage(profile?.pending_reason ?? null)
  const firstName = profile?.full_name.split(' ')[0]
  return (
    <Shell>
      <h1 className="font-display text-3xl font-bold">Únete a tu coach</h1>
      <p className="text-[17px] text-muted">
        {firstName ? `Hola, ${firstName}. ` : ''}Escribe el código que te mandó tu coach. Con él verás las rutinas de tu grupo.
      </p>
      {reason && <Alert tone="warn">{reason}</Alert>}
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label="Código" value={code} onChange={(e) => setCode(e.target.value)}
          autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="G-XXXX-XXXX"
          hint="Empieza con G- (alumnos) o E- (coaches). No importa si usas mayúsculas o minúsculas." />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" busy={busy}>Unirme</Button>
      </form>
      <p className="text-[13px] text-muted">
        Al unirte, tu coach podrá ver tu historial de entrenamiento y los pesos que anotes. <Link className="underline" to="/privacidad">Aviso de privacidad</Link>
      </p>
      <p className="text-[13px]"><Link className="underline text-muted" to="/perfil">Mi cuenta</Link></p>
    </Shell>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return <main className="max-w-md mx-auto p-6 pt-12 flex flex-col gap-5">{children}</main>
}
