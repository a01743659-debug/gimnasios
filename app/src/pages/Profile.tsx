import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { deleteMyAccount, friendly, signOut, updateMyName } from '../lib/api'
import { Alert, Button, Card, ConfirmDialog, Field, GroupPill, PageTitle } from '../ui/ui'

const ROLE_LABEL = { admin: 'Administrador', head_coach: 'Head coach', coach: 'Coach', student: 'Alumno', pending: 'Sin grupo' }

export default function Profile() {
  const { profile, session, reload } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState(profile?.full_name ?? '')
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  if (!profile) return null
  const canDelete = profile.role === 'student' || profile.role === 'pending'

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) { setMsg({ tone: 'error', text: 'Escribe tu nombre.' }); return }
    setBusy(true)
    try { await updateMyName(profile!.id, name); await reload(); setMsg({ tone: 'ok', text: 'Guardado ✓' }) }
    catch (err) { setMsg({ tone: 'error', text: friendly(err) }) }
    finally { setBusy(false) }
  }

  async function remove() {
    setDeleting(true)
    try { await deleteMyAccount(); navigate('/entrar', { replace: true }) }
    catch (err) { setMsg({ tone: 'error', text: friendly(err) }); setConfirm(false) }
    finally { setDeleting(false) }
  }

  return (
    <div className="max-w-lg flex flex-col gap-4">
      <PageTitle sub={session?.user.email}>Mi cuenta</PageTitle>
      <Card className="flex flex-wrap gap-2 items-center">
        <span className="font-semibold">{ROLE_LABEL[profile.role]}</span>
        {profile.group_code && <GroupPill group={profile.group_code} />}
      </Card>
      <form onSubmit={save} className="flex flex-col gap-3">
        <Field label="Nombre" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <Button type="submit" busy={busy} className="self-start">Guardar nombre</Button>
      </form>
      <hr className="border-line" />
      <Button variant="secondary" className="self-start" onClick={async () => { await signOut(); navigate('/entrar', { replace: true }) }}>Cerrar sesión</Button>
      <Link className="underline text-[15px] text-muted" to="/privacidad">Aviso de privacidad</Link>
      {canDelete && (
        <>
          <Button variant="ghost" className="self-start text-red-800" onClick={() => setConfirm(true)}>Borrar mi cuenta</Button>
          <ConfirmDialog open={confirm} busy={deleting} title="¿Borrar tu cuenta?"
            message="Se borran tu cuenta, tu historial y todos tus pesos. No se puede deshacer."
            confirmLabel="Borrar para siempre" onConfirm={remove} onCancel={() => setConfirm(false)} />
        </>
      )}
    </div>
  )
}
