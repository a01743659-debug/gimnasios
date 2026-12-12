// Historial (docs/diseno.md): lista de sesiones y detalle con las series anotadas.
// El detalle es el mismo para el alumno y para su coach (solo lectura).
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { friendly, getSessionDetail, listSessions, type SessionDetail, type SessionSummary } from '../lib/api'
import { dayLabel } from '../lib/dates'
import { formatSet, prescription } from '../lib/workout'
import { Card, EmptyState, ErrorState, Loading, PageTitle, Pill } from '../ui/ui'

export function SessionList({ studentId, linkTo, empty }: { studentId: string; linkTo: (id: string) => string; empty: { title: string; message: string } }) {
  const [rows, setRows] = useState<SessionSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    setError(null); setRows(null)
    try { setRows(await listSessions(studentId)) } catch (e) { setError(friendly(e)) }
  }, [studentId])
  useEffect(() => { void load() }, [load])

  if (error) return <ErrorState title="No se pudo cargar el historial" message={error} onRetry={load} />
  if (!rows) return <Loading label="Cargando historial…" />
  if (!rows.length) return <EmptyState {...empty} />
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((s) => (
        <li key={s.id}>
          <Link to={linkTo(s.id)} className="block rounded-2xl border border-line bg-white p-4 hover:border-brand focus-visible:outline-2 focus-visible:outline-brand">
            <div className="flex justify-between items-start gap-2">
              <div>
                <p className="font-semibold">{dayLabel(s.day)}</p>
                <p className="text-[14px] text-muted">{s.title || 'Sin título'} · Grupo {s.group_code}</p>
              </div>
              {s.completed_at ? <Pill tone="ok">Completada</Pill> : <Pill tone="warn">Sin terminar</Pill>}
            </div>
            <p className="text-[14px] text-muted mt-1">
              {s.checked} ejercicio{s.checked === 1 ? '' : 's'} hecho{s.checked === 1 ? '' : 's'} · {s.sets} serie{s.sets === 1 ? '' : 's'} anotada{s.sets === 1 ? '' : 's'}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function SessionView({ sessionId, back }: { sessionId: string; back: { to: string; label: string } }) {
  const [data, setData] = useState<SessionDetail | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    setError(null); setData(undefined)
    try { setData(await getSessionDetail(sessionId)) } catch (e) { setError(friendly(e)) }
  }, [sessionId])
  useEffect(() => { void load() }, [load])

  const backLink = <Link to={back.to} className="min-h-11 inline-flex items-center font-semibold text-brand-dark">‹ {back.label}</Link>
  if (error) return <div className="flex flex-col gap-3">{backLink}<ErrorState title="No se pudo cargar la sesión" message={error} onRetry={load} /></div>
  if (data === undefined) return <Loading label="Cargando sesión…" />
  if (data === null) return <div className="flex flex-col gap-3">{backLink}<EmptyState title="No encontramos esa sesión" message="Puede que ya no exista." /></div>

  const { session, day } = data
  const checked = new Set(session.checked)
  return (
    <div className="flex flex-col gap-4">
      {backLink}
      <div className="flex flex-col gap-1">
        <p className="text-[14px] text-muted">{dayLabel(day.day)} · Grupo {day.group_code}</p>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-3xl font-bold">{day.title || 'Sesión'}</h1>
          {session.completed_at ? <Pill tone="ok">Completada</Pill> : <Pill tone="warn">Sin terminar</Pill>}
        </div>
      </div>
      {day.blocks.filter((b) => b.items.length).map((b) => (
        <section key={b.id} aria-label={b.name} className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-bold">{b.name}</h2>
          {b.items.map((it) => {
            const sets = session.sets.filter((s) => s.routine_item_id === it.id).sort((x, y) => x.set_number - y.set_number)
            return (
              <Card key={it.id} className="flex flex-col gap-1">
                <div className="flex justify-between gap-2">
                  <span className="font-semibold">{it.exercise.name}</span>
                  {checked.has(it.id) ? <Pill tone="ok">Hecho ✓</Pill> : <Pill>No marcado</Pill>}
                </div>
                {prescription(it) && <p className="text-[14px] text-muted">Indicado: {prescription(it)}</p>}
                {sets.length > 0 && (
                  <ol className="text-[15px] flex flex-col">
                    {sets.map((s) => <li key={s.set_number}>Serie {s.set_number}: {formatSet(it.exercise.measure, s) || '—'}</li>)}
                  </ol>
                )}
              </Card>
            )
          })}
        </section>
      ))}
    </div>
  )
}

/** Pantallas del alumno: /historial y /historial/:id */
export default function History() {
  const { profile } = useAuth()
  const { id } = useParams()
  if (id) return <SessionView sessionId={id} back={{ to: '/historial', label: 'Historial' }} />
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Historial</PageTitle>
      <SessionList studentId={profile!.id} linkTo={(s) => `/historial/${s}`}
        empty={{ title: 'Aún no tienes sesiones', message: 'Cuando marques o anotes algo en tu rutina de hoy, aparecerá aquí.' }} />
    </div>
  )
}
