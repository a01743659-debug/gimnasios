// Planeador semanal del coach: lunes a viernes de un grupo, crear o copiar días y semanas.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { copyDay, copyWeek, createDay, friendly, listDays, listRecentDays, type DaySummary } from '../lib/api'
import { addDays, localToday, mondayOf, shortDate, weekDates, weekdayName, weekLabel } from '../lib/dates'
import { GROUP_LABEL, GROUPS, type Group } from '../lib/types'
import { Alert, Button, Card, ErrorState, Loading, Modal, Select } from '../ui/ui'

/** Semana que se muestra al abrir: la actual; en sábado o domingo, la siguiente. */
function defaultMonday(): string {
  const today = localToday()
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay()
  return dow === 0 || dow === 6 ? addDays(mondayOf(today), 7) : mondayOf(today)
}

export default function Week() {
  const [params, setParams] = useSearchParams()
  const group = (GROUPS.includes(params.get('g') as Group) ? params.get('g') : 'A') as Group
  const monday = mondayOf(params.get('w') ?? defaultMonday())
  const dates = weekDates(monday)
  const navigate = useNavigate()

  const [days, setDays] = useState<DaySummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Error de una acción (crear un día): se avisa sin tapar la semana. */
  const [actionError, setActionError] = useState<string | null>(null)
  const latest = useRef(0)
  const [busyDay, setBusyDay] = useState<string | null>(null)
  const [copyTo, setCopyTo] = useState<string | null>(null)
  const [copyWeekOpen, setCopyWeekOpen] = useState(false)

  const load = useCallback(async () => {
    // Al cambiar rápido de semana o de grupo, solo cuenta la respuesta de la última vista pedida.
    const mine = ++latest.current
    setError(null); setDays(null)
    try {
      const d = await listDays(group, monday, addDays(monday, 4))
      if (mine === latest.current) setDays(d)
    } catch (e) { if (mine === latest.current) setError(friendly(e)) }
  }, [group, monday])
  useEffect(() => { void load() }, [load])

  const go = (g: Group, w: string) => setParams({ g, w }, { replace: true })

  async function create(date: string) {
    setBusyDay(date); setActionError(null)
    try { navigate(`/semana/dia/${await createDay(group, date)}`) } catch (e) {
      // P. ej. otra pestaña ya creó ese día: se avisa y se recarga la semana para mostrarlo.
      setActionError(friendly(e)); setBusyDay(null); void load()
    }
  }

  return (
    <div className="flex flex-col gap-4 max-w-[1400px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button variant="secondary" aria-label="Semana anterior" onClick={() => go(group, addDays(monday, -7))}>‹</Button>
          <h1 className="font-display text-2xl md:text-3xl font-bold px-2">{weekLabel(monday)}</h1>
          <Button variant="secondary" aria-label="Semana siguiente" onClick={() => go(group, addDays(monday, 7))}>›</Button>
        </div>
        <Button variant="secondary" onClick={() => setCopyWeekOpen(true)}>Copiar otra semana…</Button>
      </div>

      <div role="tablist" aria-label="Grupo" className="flex gap-2 flex-wrap">
        {GROUPS.map((g) => (
          <button key={g} role="tab" aria-selected={g === group} onClick={() => go(g, monday)}
            className={`min-h-11 px-4 rounded-full font-semibold text-[15px] border ${g === group ? 'bg-ink text-white border-ink' : 'bg-white text-ink border-slate-300 hover:bg-slate-50'}`}>
            {g} · {GROUP_LABEL[g]}
          </button>
        ))}
      </div>

      {actionError && <Alert>{actionError}</Alert>}
      {error && <ErrorState title="Algo salió mal" message={error} onRetry={load} />}
      {!days && !error && <Loading label="Cargando semana…" />}
      {days && (
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(160px,1fr))]">
          {dates.map((date) => {
            const d = days.find((x) => x.day === date)
            const label = `${weekdayName(date)} ${shortDate(date)}`
            return (
              <section key={date} aria-label={label}>
                <Card className="flex flex-col gap-3 h-full">
                  <div>
                    <p className="font-semibold">{weekdayName(date)}</p>
                    <p className="text-[13px] text-muted">{shortDate(date)}</p>
                  </div>
                  {d ? (
                    <>
                      <p className="font-display text-lg font-bold leading-tight">{d.title || 'Sin título'}</p>
                      <ul className="text-[14px] text-muted flex flex-col gap-0.5">
                        {d.blocks.map((b, i) => <li key={i}>{b.name} · {b.count}</li>)}
                      </ul>
                      <Button variant="secondary" className="mt-auto" onClick={() => navigate(`/semana/dia/${d.id}`)}>Editar</Button>
                    </>
                  ) : (
                    <>
                      <p className="text-[14px] text-muted">Sin rutina todavía.</p>
                      <div className="mt-auto flex flex-col gap-2">
                        <Button busy={busyDay === date} onClick={() => create(date)}>Crear rutina</Button>
                        <Button variant="ghost" onClick={() => setCopyTo(date)}>Copiar de otro día</Button>
                      </div>
                    </>
                  )}
                </Card>
              </section>
            )
          })}
        </div>
      )}
      <p className="text-[13px] text-muted">Los alumnos del grupo ven cada día a partir de esa fecha. Sábado y domingo se muestran como descanso.</p>

      {copyTo && <CopyDayDialog toDate={copyTo} group={group} onClose={() => setCopyTo(null)}
        onDone={(id) => navigate(`/semana/dia/${id}`)} />}
      {copyWeekOpen && <CopyWeekDialog monday={monday} group={group} onClose={() => setCopyWeekOpen(false)}
        onDone={() => { setCopyWeekOpen(false); void load() }} />}
    </div>
  )
}

function CopyDayDialog({ toDate, group, onClose, onDone }: { toDate: string; group: Group; onClose: () => void; onDone: (id: string) => void }) {
  const [options, setOptions] = useState<Awaited<ReturnType<typeof listRecentDays>> | null>(null)
  const [source, setSource] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { listRecentDays().then(setOptions).catch((e) => setError(friendly(e))) }, [])

  async function submit() {
    if (!source) { setError('Elige el día que quieres copiar.'); return }
    setBusy(true); setError(null)
    try { onDone(await copyDay(source, toDate, group)) } catch (e) { setError(friendly(e)); setBusy(false) }
  }

  return (
    <Modal open title={`Copiar a ${weekdayName(toDate).toLowerCase()} ${shortDate(toDate)}`} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {!options && !error && <p className="text-muted">Cargando días…</p>}
        {options && options.length === 0 && <p className="text-muted">Aún no tienes días armados para copiar.</p>}
        {options && options.length > 0 && (
          <Select label="Copiar de" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">Elige un día…</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>{weekdayName(o.day)} {shortDate(o.day)} · Grupo {o.group_code} · {o.title || 'Sin título'}</option>
            ))}
          </Select>
        )}
        <p className="text-[13px] text-muted">Se crea una copia independiente: cambiarla no cambia el original.</p>
        {error && <Alert>{error}</Alert>}
        <Button busy={busy} onClick={submit} disabled={!options?.length}>Copiar</Button>
      </div>
    </Modal>
  )
}

function CopyWeekDialog({ monday, group, onClose, onDone }: { monday: string; group: Group; onClose: () => void; onDone: () => void }) {
  const weeks = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => addDays(monday, -7 * n))
  const [from, setFrom] = useState(weeks[0])
  const [fromGroup, setFromGroup] = useState<Group>(group)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<number | null>(null)

  async function submit() {
    setBusy(true); setError(null)
    try { setDone(await copyWeek(fromGroup, from, monday, group)) } catch (e) { setError(friendly(e)) } finally { setBusy(false) }
  }

  return (
    <Modal open title="Copiar otra semana" onClose={done === null ? onClose : onDone}>
      {done !== null ? (
        <div className="flex flex-col gap-4">
          <Alert tone="ok">{done === 0 ? 'Esa semana no tenía rutinas; no se copió nada.' : `Listo: se copiaron ${done} día${done === 1 ? '' : 's'}.`}</Alert>
          <Button onClick={onDone}>Ver la semana</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-muted text-[15px]">Se copia a la {weekLabel(monday).toLowerCase()}, grupo {group}. La semana debe estar vacía.</p>
          <Select label="Semana de origen" value={from} onChange={(e) => setFrom(e.target.value)}>
            {weeks.map((w, i) => <option key={w} value={w}>{weekLabel(w)}{i === 0 ? ' (anterior)' : ''}</option>)}
          </Select>
          <Select label="Grupo de origen" value={fromGroup} onChange={(e) => setFromGroup(e.target.value as Group)}>
            {GROUPS.map((g) => <option key={g} value={g}>{g} · {GROUP_LABEL[g]}</option>)}
          </Select>
          {error && <Alert>{error}</Alert>}
          <Button busy={busy} onClick={submit}>Copiar semana</Button>
        </div>
      )}
    </Modal>
  )
}
