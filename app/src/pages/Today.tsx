// Rutina de hoy del alumno (docs/diseno.md: "Hoy" y "Ejercicio"). La lista marca cada ejercicio;
// al abrir uno se anotan las series y "Hecho · siguiente" lleva al que sigue.
// Las marcas y pesos se guardan solos con aviso visible y reintento sin señal (plan L10).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { unlockAudio } from '../lib/sounds'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import {
  completeSession, friendly, getMyDay, getMySession, lastTimeByExercise, saveSet, setItemChecked, startSession,
  teamToday, type DayBlock, type DayFull, type SetLog, type SetValues,
} from '../lib/api'
import { dayLabel, weekdayName } from '../lib/dates'
import { isOffline, recall, remember } from '../lib/offline'
import { useSaver, type SaveStatus } from '../lib/useSaver'
import { timerSummary } from '../lib/timer'
import { formatLast, prescription } from '../lib/workout'
import { IntervalTimer } from '../ui/IntervalTimer'
import { SaveRejected, SaveStatusPill } from '../ui/SaveStatusPill'
import { Alert, Button, EmptyState, ErrorState, Loading, Modal } from '../ui/ui'
import { ExerciseView } from './ExerciseView'

type Session = { id: string | null; completed_at: string | null; checked: Set<string>; sets: SetLog[] }
type Loaded = { date: string; day: DayFull | null; last: Record<string, SetLog[]> }
type Saved = { data: Loaded; session: Omit<Session, 'checked'> & { checked: string[] } }

export default function Today() {
  const { profile } = useAuth()
  const me = profile!.id
  const [params, setParams] = useSearchParams()
  const openId = params.get('e')
  const [data, setData] = useState<Loaded | null>(null)
  const [session, setSession] = useState<Session>({ id: null, completed_at: null, checked: new Set(), sets: [] })
  const [error, setError] = useState<string | null>(null)
  const [confirmFinish, setConfirmFinish] = useState(false)
  const [timerBlock, setTimerBlock] = useState<DayBlock | null>(null)
  /** true cuando no hay señal y se muestra la última copia guardada (solo lectura). */
  const [offline, setOffline] = useState(false)
  const saver = useSaver()
  const starting = useRef<Promise<string> | null>(null)

  const load = useCallback(async () => {
    setError(null); setData(null)
    try {
      const date = await teamToday()
      const day = await getMyDay(date)
      const s = day ? await getMySession(day.id, me) : null
      const items = day ? day.blocks.flatMap((b) => b.items) : []
      const last = await lastTimeByExercise(me, [...new Set(items.map((i) => i.exercise_id))], s?.id)
      starting.current = s ? Promise.resolve(s.id) : null
      setSession({ id: s?.id ?? null, completed_at: s?.completed_at ?? null, checked: new Set(s?.checked), sets: s?.sets ?? [] })
      setData({ date, day, last })
      setOffline(false)
    } catch (e) {
      const saved = isOffline(e) ? recall<Saved>(`hoy:${me}`) : null
      if (!saved) { setError(friendly(e)); return }
      setSession({ ...saved.session, checked: new Set(saved.session.checked) })
      setData(saved.data)
      setOffline(true)
    }
  }, [me])

  // Cada cambio deja una copia local para poder ver la rutina sin señal.
  useEffect(() => {
    if (data && !offline) remember(`hoy:${me}`, { data, session: { ...session, checked: [...session.checked] } } satisfies Saved)
  }, [data, session, offline, me])
  useEffect(() => { void load() }, [load])

  const items = useMemo(() => data?.day?.blocks.flatMap((b) => b.items.map((it) => ({ it, block: b.name }))) ?? [], [data])

  /** La sesión se crea con la primera marca o peso; si falla, el siguiente intento la vuelve a pedir. */
  const sessionId = useCallback(() => {
    starting.current ??= startSession(data!.day!.id, me).then((id) => {
      setSession((s) => ({ ...s, id }))
      return id
    }).catch((e) => { starting.current = null; throw e })
    return starting.current
  }, [data, me])

  function finish() {
    setConfirmFinish(false)
    setSession((s) => ({ ...s, completed_at: s.completed_at ?? new Date().toISOString() }))
    saver.run('complete', async () => completeSession(await sessionId()))
  }

  function setChecked(itemId: string, done: boolean) {
    if (offline) return
    const checked = new Set(session.checked)
    if (done) checked.add(itemId); else checked.delete(itemId)
    setSession((s) => ({ ...s, checked }))
    saver.run(`check:${itemId}`, async () => setItemChecked(await sessionId(), itemId, done))
    if (done && !session.completed_at && items.every(({ it }) => checked.has(it.id))) finish()
  }

  function setSet(itemId: string, setNumber: number, v: SetValues) {
    if (offline) return
    setSession((s) => ({
      ...s,
      sets: [...s.sets.filter((x) => !(x.routine_item_id === itemId && x.set_number === setNumber)), { routine_item_id: itemId, set_number: setNumber, ...v }],
    }))
    saver.run(`set:${itemId}:${setNumber}`, async () => saveSet(await sessionId(), itemId, setNumber, v))
  }

  const open = (id: string | null) => setParams(id ? { e: id } : {})

  if (error) return <ErrorState title="No se pudo cargar tu rutina" message={error} onRetry={load} />
  if (!data) return <Loading label="Cargando tu rutina…" />

  const { date, day, last } = data
  if (!day || items.length === 0) {
    const weekend = ['Sábado', 'Domingo'].includes(weekdayName(date))
    return (
      <div className="flex flex-col gap-4">
        <Header date={date} />
        {weekend
          ? <EmptyState title="Hoy es día de descanso" message="Recupérate bien. El lunes tendrás tu rutina aquí." />
          : <EmptyState title="Aún no hay rutina para hoy" message="Tu coach todavía no la publica. Vuelve a revisar más tarde."
              action={<Button variant="secondary" onClick={load}>Revisar otra vez</Button>} />}
      </div>
    )
  }

  const index = items.findIndex(({ it }) => it.id === openId)
  if (index >= 0) {
    const { it, block } = items[index]
    const next = items.slice(index + 1).find(({ it: n }) => !session.checked.has(n.id))
    return (
      <ExerciseView key={it.id} item={it} block={block} status={saver.status} rejected={saver.status === 'rejected' ? saver.error : null} onRetry={saver.retry} readOnly={offline}
        done={session.checked.has(it.id)} sets={session.sets.filter((s) => s.routine_item_id === it.id)}
        last={last[it.exercise_id] ?? []} hasNext={!!next}
        onSet={(n, v) => setSet(it.id, n, v)}
        onUncheck={() => setChecked(it.id, false)}
        onDone={() => { if (!session.checked.has(it.id)) setChecked(it.id, true); open(next ? next.it.id : null) }}
        onBack={() => open(null)} />
    )
  }

  const doneCount = items.filter(({ it }) => session.checked.has(it.id)).length
  const missing = items.length - doneCount
  return (
    <div className="flex flex-col gap-4">
      <Header date={date} title={day.title} status={saver.status} onRetry={saver.retry} />
      <SaveRejected message={saver.status === 'rejected' ? saver.error : null} />
      {offline && <OfflineNotice onRetry={load} />}
      {session.completed_at
        ? <Alert tone="ok">¡Sesión completada! Buen trabajo.</Alert>
        : <p className="text-muted" aria-live="polite">{doneCount} de {items.length} ejercicios hechos</p>}
      {day.blocks.filter((b) => b.items.length).map((b) => (
        <section key={b.id} aria-label={b.name} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold">{b.name}</h2>
            {b.timer_work_sec != null && b.timer_rounds != null && (
              <Button variant="secondary" onClick={() => { unlockAudio(); setTimerBlock(b) }}>⏱ Iniciar temporizador</Button>
            )}
          </div>
          {timerSummary(b) && <p className="text-[14px] text-muted -mt-1">{timerSummary(b)}</p>}
          <ul className="flex flex-col gap-2">
            {b.items.map((it) => {
              const done = session.checked.has(it.id)
              const prev = formatLast(it.exercise.measure, last[it.exercise_id] ?? [])
              return (
                <li key={it.id} className={`flex items-center gap-2 rounded-2xl border p-2 ${done ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-line'}`}>
                  <button type="button" aria-label={`Marcar ${it.exercise.name}`} aria-pressed={done} disabled={offline} onClick={() => setChecked(it.id, !done)}
                    className={`size-12 shrink-0 rounded-full border-2 grid place-items-center text-xl font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-brand ${done ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 text-transparent'}`}>✓</button>
                  <button type="button" onClick={() => open(it.id)}
                    className="flex-1 min-w-0 min-h-12 text-left flex items-center gap-2 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-brand">
                    <span className="flex-1 min-w-0 flex flex-col">
                      <span className={`font-semibold ${done ? 'line-through decoration-2 text-muted' : ''}`}>{it.exercise.name}</span>
                      {prescription(it) && <span className="text-[14px] text-muted">{prescription(it)}</span>}
                      {prev && <span className="text-[13px] text-muted">Última vez: {prev}</span>}
                    </span>
                    <span aria-hidden className="text-2xl text-muted px-1">›</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {!session.completed_at && doneCount > 0 && !offline && (
        <Button variant="secondary" onClick={() => setConfirmFinish(true)}>Terminar sesión</Button>
      )}
      {timerBlock && timerBlock.timer_work_sec != null && timerBlock.timer_rounds != null && (
        <IntervalTimer title={timerBlock.name} names={timerBlock.items.map((it) => it.exercise.name)}
          config={{ work: timerBlock.timer_work_sec, rest: timerBlock.timer_rest_sec, rounds: timerBlock.timer_rounds }}
          onClose={() => setTimerBlock(null)} />
      )}
      <Modal open={confirmFinish} title="¿Terminar la sesión?" onClose={() => setConfirmFinish(false)}>
        <div className="flex flex-col gap-4">
          <p>Te {missing === 1 ? 'falta 1 ejercicio' : `faltan ${missing} ejercicios`}. Tu coach verá la sesión como terminada.</p>
          <Button onClick={finish}>Terminar sesión</Button>
          <Button variant="ghost" onClick={() => setConfirmFinish(false)}>Seguir entrenando</Button>
        </div>
      </Modal>
    </div>
  )
}

function Header({ date, title, status, onRetry }: { date: string; title?: string; status?: SaveStatus; onRetry?: () => void }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 min-h-9">
        <p className="text-[14px] text-muted">{dayLabel(date)}</p>
        {status && onRetry && <SaveStatusPill status={status} onRetry={onRetry} />}
      </div>
      <h1 className="font-display text-3xl font-bold">{title || 'Rutina de hoy'}</h1>
    </div>
  )
}

function OfflineNotice({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert tone="info">
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span>Sin conexión: estás viendo la última versión guardada. Para marcar o anotar pesos necesitas señal.</span>
        <Button variant="secondary" onClick={onRetry}>Reintentar</Button>
      </span>
    </Alert>
  )
}
