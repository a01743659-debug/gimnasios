// Editor de un día: título, bloques y ejercicios (tomados del banco). Cada cambio se guarda al
// salir del campo, con indicador visible de guardado y botón para reintentar (plan L10).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  addBlock, addItem, deleteBlock, deleteDay, friendly, getDay, listExercises, removeItem, renameBlock, setBlockTimer, updateDay, updateItem,
  type DayBlock, type DayFull, type DayItem, type Exercise,
} from '../lib/api'
import { dayLabel, mondayOf } from '../lib/dates'
import { GROUP_LABEL, MEASURE_LABEL } from '../lib/types'
import { useSaver } from '../lib/useSaver'
import { timerSummary } from '../lib/timer'
import { BlockTimerModal } from './BlockTimerModal'
import { SaveRejected, SaveStatusPill } from '../ui/SaveStatusPill'
import { Alert, Button, Card, ConfirmDialog, ErrorState, Field, Loading, Pill, Select } from '../ui/ui'

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const REPS_HINT = { weight_reps: '8', reps: '12', time: '45 s', distance: '400 m' } as const

export default function DayEditor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [day, setDay] = useState<DayFull | null>(null)
  const [bank, setBank] = useState<Exercise[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const saver = useSaver()
  const opCount = useRef(0)
  const [target, setTarget] = useState('')
  const [query, setQuery] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [blockToDelete, setBlockToDelete] = useState<DayBlock | null>(null)
  const [timerBlock, setTimerBlock] = useState<DayBlock | null>(null)

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      const [d, ex] = await Promise.all([getDay(id!), listExercises()])
      if (!d) { setLoadError('Este día ya no existe.'); return }
      setDay(d); setBank(ex.filter((e) => !e.archived))
      setTarget((t) => t || (d.blocks.find((b) => b.name === 'Principal') ?? d.blocks[0])?.id || '')
    } catch (e) { setLoadError(friendly(e)) }
  }, [id])
  useEffect(() => { void load() }, [load])

  /**
   * Guarda un cambio en orden, con aviso visible y reintento sin señal (mismo mecanismo que la
   * rutina del alumno). `key` agrupa cambios del mismo campo: solo se guarda el último valor.
   */
  const { run } = saver
  const persist = useCallback((fn: () => Promise<void>, key = `cambio:${++opCount.current}`) => run(key, fn), [run])

  const patchBlocks = (fn: (blocks: DayBlock[]) => DayBlock[]) => setDay((d) => (d ? { ...d, blocks: fn(d.blocks) } : d))
  const patchItem = (itemId: string, patch: Partial<DayItem>) =>
    patchBlocks((bs) => bs.map((b) => ({ ...b, items: b.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) })))

  const visibleBank = useMemo(() => bank.filter((e) => !query.trim() || fold(e.name).includes(fold(query.trim()))), [bank, query])

  if (loadError) return <ErrorState title="No pudimos abrir el día" message={loadError} onRetry={load} />
  if (!day) return <Loading label="Cargando día…" />
  const back = () => navigate(`/semana?g=${day.group_code}&w=${mondayOf(day.day)}`)

  async function add(ex: Exercise) {
    const block = day!.blocks.find((b) => b.id === target)
    if (!block) return
    persist(async () => {
      const created = await addItem(block.id, ex.id, block.items.length)
      patchBlocks((bs) => bs.map((b) => (b.id === block.id ? { ...b, items: [...b.items, created] } : b)))
    })
  }

  async function move(block: DayBlock, index: number, dir: -1 | 1) {
    const other = block.items[index + dir]
    const cur = block.items[index]
    if (!other) return
    const items = [...block.items]
    items[index] = { ...other, position: cur.position }
    items[index + dir] = { ...cur, position: other.position }
    patchBlocks((bs) => bs.map((b) => (b.id === block.id ? { ...b, items } : b)))
    persist(async () => {
      await updateItem(cur.id, { position: other.position })
      await updateItem(other.id, { position: cur.position })
    })
  }

  return (
    <div className="flex flex-col gap-4 max-w-[1400px]">
      <div className="flex flex-wrap justify-between items-start gap-3">
        <div className="flex-1 min-w-0 sm:min-w-64 flex flex-col gap-3">
          <p className="text-muted font-semibold">{dayLabel(day.day)} · Grupo {day.group_code} · {GROUP_LABEL[day.group_code]}</p>
          <Field label="Título del día" defaultValue={day.title} maxLength={60} placeholder="Ej. Inferior"
            onBlur={(e) => { const title = e.target.value.trim(); if (title !== day.title) persist(async () => { await updateDay(day.id, { title }); setDay((d) => d && { ...d, title }) }, 'título') }} />
        </div>
        <div className="flex items-center gap-3">
          <SaveStatusPill status={saver.status} onRetry={saver.retry} savedText="Cambios guardados ✓" />
          <Button onClick={back} disabled={saver.status === 'saving'}>Listo</Button>
        </div>
      </div>
      {saver.status === 'failed' && <Alert>No se guardó el último cambio. Revisa tu internet y toca Reintentar.</Alert>}
      <SaveRejected message={saver.status === 'rejected' ? saver.error : null} />
      {deleteError && <Alert>{deleteError}</Alert>}

      <div className="grid gap-4 lg:grid-cols-[1fr_320px] items-start">
        <div className="flex flex-col gap-4 min-w-0">
          {day.blocks.map((block) => (
            <section key={block.id} aria-label={block.name}>
              <Card className="flex flex-col gap-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div className="min-w-0">
                    <h2 className="font-display text-xl font-bold">{block.name}</h2>
                    {timerSummary(block) && <p className="text-[14px] text-muted">⏱ {timerSummary(block)}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button variant="ghost" onClick={() => setTimerBlock(block)}>Temporizador</Button>
                    <Button variant="ghost" onClick={() => {
                      const name = window.prompt('Nuevo nombre del bloque', block.name)?.trim()
                      if (name && name !== block.name) persist(async () => { await renameBlock(block.id, name); patchBlocks((bs) => bs.map((b) => (b.id === block.id ? { ...b, name } : b))) })
                    }}>Renombrar</Button>
                    <Button variant="ghost" className="text-red-800" onClick={() => setBlockToDelete(block)}>Quitar</Button>
                  </div>
                </div>
                {block.items.length === 0 ? (
                  <p className="text-muted text-[15px]">Sin ejercicios. Elige este bloque en "Añadir a" y toca "Añadir" en el banco.</p>
                ) : (
                  <ol className="flex flex-col gap-2">
                    {block.items.map((it, i) => (
                      <li key={it.id} className="border border-line rounded-xl p-3 flex flex-col gap-2">
                        <div className="flex flex-wrap justify-between items-center gap-2">
                          <span className="font-semibold">{it.exercise.name}</span>
                          <div className="flex gap-1 items-center">
                            <Pill>{MEASURE_LABEL[it.exercise.measure]}</Pill>
                            <Button variant="ghost" aria-label={`Subir ${it.exercise.name}`} disabled={i === 0} onClick={() => move(block, i, -1)}>↑</Button>
                            <Button variant="ghost" aria-label={`Bajar ${it.exercise.name}`} disabled={i === block.items.length - 1} onClick={() => move(block, i, 1)}>↓</Button>
                            <Button variant="ghost" className="text-red-800" aria-label={`Quitar ${it.exercise.name}`}
                              onClick={() => persist(async () => { await removeItem(it.id); patchBlocks((bs) => bs.map((b) => ({ ...b, items: b.items.filter((x) => x.id !== it.id) }))) })}>✕</Button>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <SmallInput label="Series" name={it.exercise.name} type="number" min={1} max={20} value={it.sets ?? ''}
                            onCommit={(v) => { const sets = v === '' ? null : Math.min(20, Math.max(1, Number(v))); if (sets !== it.sets) persist(async () => { await updateItem(it.id, { sets }); patchItem(it.id, { sets }) }, `${it.id}:series`) }} />
                          <SmallInput label={it.exercise.measure === 'time' ? 'Tiempo' : it.exercise.measure === 'distance' ? 'Distancia' : 'Reps'} name={it.exercise.name}
                            value={it.reps} placeholder={REPS_HINT[it.exercise.measure]} maxLength={20}
                            onCommit={(reps) => { if (reps !== it.reps) persist(async () => { await updateItem(it.id, { reps }); patchItem(it.id, { reps }) }, `${it.id}:reps`) }} />
                          <SmallInput label="Descanso (s)" name={it.exercise.name} type="number" min={0} max={1800} value={it.rest_sec ?? ''}
                            onCommit={(v) => { const rest_sec = v === '' ? null : Math.min(1800, Math.max(0, Number(v))); if (rest_sec !== it.rest_sec) persist(async () => { await updateItem(it.id, { rest_sec }); patchItem(it.id, { rest_sec }) }, `${it.id}:descanso`) }} />
                          <SmallInput label="Nota" name={it.exercise.name} value={it.notes} maxLength={200} placeholder="Ej. RPE 8"
                            onCommit={(notes) => { if (notes !== it.notes) persist(async () => { await updateItem(it.id, { notes }); patchItem(it.id, { notes }) }, `${it.id}:notas`) }} />
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
            </section>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => {
              const name = window.prompt('Nombre del bloque nuevo', 'Accesorios')?.trim()
              if (name) persist(async () => { const b = await addBlock(day.id, name, day.blocks.length); patchBlocks((bs) => [...bs, b]); setTarget(b.id) })
            }}>+ Añadir bloque</Button>
            <Button variant="ghost" className="text-red-800 ml-auto" onClick={() => setConfirmDelete(true)}>Borrar día</Button>
          </div>
        </div>

        <aside aria-label="Banco de ejercicios" className="min-w-0 lg:sticky lg:top-4">
          <Card className="flex flex-col gap-3">
            <h2 className="font-display text-lg font-bold">Banco de ejercicios</h2>
            <Select label="Añadir a" value={target} onChange={(e) => setTarget(e.target.value)}>
              {day.blocks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
            <Field label="Buscar" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
            {bank.length === 0 ? (
              <p className="text-muted text-[15px]">Tu banco está vacío. Agrega ejercicios en la sección Ejercicios.</p>
            ) : (
              <ul className="flex flex-col gap-1 max-h-[55vh] overflow-y-auto">
                {visibleBank.map((e) => (
                  <li key={e.id} className="flex justify-between items-center gap-2 py-1.5 border-b border-line last:border-0">
                    <div className="min-w-0">
                      <p className="font-semibold text-[15px] truncate">{e.name}</p>
                      <p className="text-[13px] text-muted">{MEASURE_LABEL[e.measure]} · {e.video_path ? 'con video' : 'sin video'}</p>
                    </div>
                    <Button variant="secondary" aria-label={`Añadir ${e.name}`} disabled={!target || saver.status === 'saving'} onClick={() => add(e)}>Añadir</Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      </div>

      <ConfirmDialog open={confirmDelete} busy={deleting} title="¿Borrar este día?"
        message="Se borra la rutina de este día para el grupo. No se puede deshacer."
        confirmLabel="Borrar día" onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setDeleting(true)
          try { await deleteDay(day.id); back() } catch (e) { setConfirmDelete(false); setDeleteError(friendly(e)) } finally { setDeleting(false) }
        }} />
      {timerBlock && (
        <BlockTimerModal block={timerBlock} onClose={() => setTimerBlock(null)} onSave={(t) => {
          const id = timerBlock.id
          setTimerBlock(null)
          persist(async () => { await setBlockTimer(id, t); patchBlocks((bs) => bs.map((b) => (b.id === id ? { ...b, ...t } : b))) }, `${id}:temporizador`)
        }} />
      )}
      <ConfirmDialog open={!!blockToDelete} title={`¿Quitar el bloque "${blockToDelete?.name}"?`}
        message="Se quitan también sus ejercicios de este día." confirmLabel="Quitar bloque"
        onCancel={() => setBlockToDelete(null)}
        onConfirm={() => {
          const b = blockToDelete!
          setBlockToDelete(null)
          persist(async () => {
            await deleteBlock(b.id)
            patchBlocks((bs) => bs.filter((x) => x.id !== b.id))
            if (target === b.id) setTarget(day.blocks.find((x) => x.id !== b.id)?.id ?? '')
          })
        }} />
    </div>
  )
}

/** Campo pequeño que avisa su valor al salir de él (onBlur). */
function SmallInput({ label, name, value, onCommit, ...rest }:
  { label: string; name: string; value: string | number; onCommit: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'name'>) {
  return (
    <label className="flex flex-col gap-1 text-[13px] font-semibold text-muted">
      {label}
      <input {...rest} aria-label={`${label} de ${name}`} defaultValue={value} key={String(value)}
        onBlur={(e) => onCommit(e.target.value.trim())}
        className="min-h-11 px-2 rounded-lg border border-line bg-white text-[16px] text-ink font-normal" />
    </label>
  )
}
