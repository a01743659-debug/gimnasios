import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { createTeam, friendly, listTeams, signOut, type Team } from '../lib/api'
import { Alert, Button, Card, CodeBox, EmptyState, ErrorState, Field, Loading, PageTitle } from '../ui/ui'
import { TeamAccess } from './Team'

/** Panel del admin: crear equipos y nombrar a su head coach. */
export default function Admin() {
  const { profile } = useAuth()
  const [teams, setTeams] = useState<Team[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<{ name: string; code: string } | null>(null)
  const [open, setOpen] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoadError(null)
    try { setTeams(await listTeams()) } catch (e) { setLoadError(friendly(e)) }
  }, [])
  useEffect(() => { void load() }, [load])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) { setError('Escribe el nombre del equipo.'); return }
    setBusy(true); setError(null)
    try {
      const r = await createTeam(name)
      setCreated({ name: name.trim(), code: r.head_code })
      setName('')
      await load()
    } catch (err) { setError(friendly(err)) } finally { setBusy(false) }
  }

  return (
    <main className="max-w-3xl mx-auto p-6 flex flex-col gap-6">
      <div className="flex justify-between items-start gap-3">
        <PageTitle sub="Crea equipos y da el código a cada head coach.">Administración</PageTitle>
        <Button variant="secondary" onClick={() => signOut()}>Salir</Button>
      </div>

      <Card>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <h2 className="font-display text-xl font-bold">Nuevo equipo</h2>
          <Field label="Nombre del equipo" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          {error && <Alert>{error}</Alert>}
          <Button type="submit" busy={busy} className="self-start">Crear equipo</Button>
        </form>
        {created && (
          <div className="mt-4">
            <Alert tone="ok">
              <div className="flex flex-col gap-2">
                <span>Equipo "{created.name}" creado. Manda este código a su head coach (sirve una vez, vence en 7 días):</span>
                <CodeBox code={created.code} label="Código de head coach" />
              </div>
            </Alert>
          </div>
        )}
      </Card>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-bold">Equipos</h2>
        {loadError ? <ErrorState title="No pudimos cargar los equipos" message={loadError} onRetry={load} />
          : !teams ? <Loading />
          : teams.length === 0 ? <EmptyState title="Aún no hay equipos" message="Crea el primero arriba." />
          : teams.map((t) => (
            <Card key={t.id} className="flex flex-col gap-3">
              <div className="flex justify-between items-center gap-3">
                <span className="font-semibold text-[17px]">{t.name}</span>
                <Button variant="secondary" aria-expanded={open === t.id} onClick={() => setOpen(open === t.id ? null : t.id)}>
                  {open === t.id ? 'Cerrar' : 'Ver accesos'}
                </Button>
              </div>
              {open === t.id && profile && <TeamAccess teamId={t.id} asAdmin myId={profile.id} />}
            </Card>
          ))}
      </section>
    </main>
  )
}
