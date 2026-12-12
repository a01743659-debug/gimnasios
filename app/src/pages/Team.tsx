// Gestión de accesos de un equipo. La usan el head coach (su equipo) y el admin (cualquier equipo).
import { useCallback, useEffect, useState } from 'react'
import { createStaffInvite, friendly, listOpenInvites, listStaff, revokeInvite, setCoachActive, type Invite, type StaffMember } from '../lib/api'
import { Alert, Button, Card, CodeBox, ConfirmDialog, EmptyState, ErrorState, Loading, Pill } from '../ui/ui'

export function TeamAccess({ teamId, asAdmin = false, myId }: { teamId: string; asAdmin?: boolean; myId: string }) {
  const [staff, setStaff] = useState<StaffMember[] | null>(null)
  const [invites, setInvites] = useState<Invite[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [newCode, setNewCode] = useState<{ code: string; role: string } | null>(null)
  const [toDeactivate, setToDeactivate] = useState<StaffMember | null>(null)

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      const [s, i] = await Promise.all([listStaff(teamId), listOpenInvites(teamId)])
      setStaff(s); setInvites(i)
    } catch (e) { setLoadError(friendly(e)) }
  }, [teamId])
  useEffect(() => { void load() }, [load])

  async function act(key: string, fn: () => Promise<void>) {
    setBusy(key); setError(null)
    try { await fn(); await load() } catch (e) { setError(friendly(e)) } finally { setBusy(null) }
  }

  if (loadError) return <ErrorState title="No pudimos cargar el equipo" message={loadError} onRetry={load} />
  if (!staff) return <Loading label="Cargando equipo…" />

  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-bold">Dar acceso a un coach</h2>
        <p className="text-muted text-[15px]">Genera un código y mándaselo. Sirve una sola vez y vence en 7 días. El coach crea su cuenta y lo escribe en "Unirme".</p>
        <div className="flex gap-2 flex-wrap">
          <Button busy={busy === 'new-coach'} onClick={() => act('new-coach', async () => setNewCode({ code: await createStaffInvite('coach', teamId), role: 'coach' }))}>Nuevo código de coach</Button>
          {asAdmin && (
            <Button variant="secondary" busy={busy === 'new-head'} onClick={() => act('new-head', async () => setNewCode({ code: await createStaffInvite('head_coach', teamId), role: 'head coach' }))}>Nuevo código de head coach</Button>
          )}
        </div>
        {newCode && (
          <Alert tone="ok">
            <div className="flex flex-col gap-2">
              <span>Código de {newCode.role} listo:</span>
              <CodeBox code={newCode.code} label={`Código de ${newCode.role}`} />
            </div>
          </Alert>
        )}
        {error && <Alert>{error}</Alert>}
      </Card>

      {invites.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-bold">Códigos sin usar</h2>
          {invites.map((i) => (
            <Card key={i.code} className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex flex-col">
                <code className="font-mono font-bold">{i.code}</code>
                <span className="text-[13px] text-muted">{i.role === 'head_coach' ? 'Head coach' : 'Coach'} · vence {new Date(i.expires_at).toLocaleDateString('es-MX')}</span>
              </div>
              <Button variant="ghost" busy={busy === i.code} onClick={() => act(i.code, () => revokeInvite(i.code))}>Anular</Button>
            </Card>
          ))}
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-bold">Coaches del equipo</h2>
        {staff.length === 0 ? (
          <EmptyState title="Aún no hay coaches" message="Genera un código y mándaselo a tu primer coach." />
        ) : staff.map((s) => (
          <Card key={s.id} className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold">{s.full_name || 'Sin nombre'}</span>
              {s.role === 'head_coach' && <Pill>Head coach</Pill>}
              {s.active ? <Pill tone="ok">Activo</Pill> : <Pill tone="error">Sin acceso</Pill>}
            </div>
            {s.id !== myId && (asAdmin || s.role === 'coach') && (
              s.active
                ? <Button variant="ghost" className="text-red-800" onClick={() => setToDeactivate(s)}>Quitar acceso</Button>
                : <Button variant="secondary" busy={busy === s.id} onClick={() => act(s.id, () => setCoachActive(s.id, true))}>Devolver acceso</Button>
            )}
          </Card>
        ))}
      </section>

      <ConfirmDialog open={!!toDeactivate} busy={busy === 'deactivate'}
        title={`¿Quitar el acceso a ${toDeactivate?.full_name || 'este coach'}?`}
        message="Ya no podrá entrar. Sus alumnos quedan sin grupo y necesitarán un código de otro coach. Sus rutinas y ejercicios no se borran."
        confirmLabel="Quitar acceso"
        onCancel={() => setToDeactivate(null)}
        onConfirm={() => {
          // Se cierra el diálogo antes: si falla, el aviso de error queda a la vista (no detrás del diálogo).
          const coach = toDeactivate!
          setToDeactivate(null)
          void act('deactivate', () => setCoachActive(coach.id, false))
        }} />
    </div>
  )
}
