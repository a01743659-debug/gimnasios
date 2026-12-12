// Editor de un día: título, bloques y ejercicios (tomados del banco). Cada cambio se guarda al
// salir del campo, con indicador visible de guardado y botón para reintentar (plan L10).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  addBlock, addItem, deleteBlock, deleteDay, friendly, getDay, listExercises, removeItem, renameBlock, updateDay, updateItem,
  type DayBlock, type DayFull, type DayItem, type Exercise,
} from '../lib/api'
import { dayLabel, mondayOf } from '../lib/dates'
import { GROUP_LABEL } from '../lib/types'
import { Alert, Button, Card, ConfirmDialog, ErrorState, Field, Loading, Pill, Select } from '../ui/ui'
import { MEASURE_LABEL } from './Exercises'

type SaveState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' } | { kind: 'failed'; retry: () => Promise<void> }

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const REPS_HINT = { weight_reps: '8', reps: '12', time: '45 s', distance: '400 m' } as const

export default function DayEditor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [day, setDay] = useState<DayFull | null>(null)
  const [bank, setBank] = useState<Exercise[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [save, setSave] = useState<SaveState>({ kind: 'idle' })
  const [target, setTarget] = useState('')
  const [query, setQuery] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [blockToDelete, setBlockToDelete] = useState<DayBlock | null>(null)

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

  /** Corre un cambio en el servidor mostrando "Guardando… / guardado / no se guardó". */
  const persist = useCallback(async (fn: () => Promise<void>) => {
    setSave({ kind: 'saving' })
    try { await fn(); setSave({ kind: 'saved' }) } catch { setSave({ kind: 'failed', retry: () => persist(fn) }) }
  }, [])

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
    await persist(async () => {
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
    await persist(async () => {
      await updateItem(cur.id, { position: other.position })
      await updateItem(other.id, { position: cur.position })
    })
  }

  return (
    <div className="flex flex-col gap-4 max-w-[1400px]">
      <div className="flex flex-wrap justify-between items-start gap-3">
        <div className="flex-1 min-w-64 flex flex-col gap-3">
          <p className="text-muted font-semibold">{dayLabel(day.day)} · Grupo {day.group_code} · {GROUP_LABEL[day.group_code]}</p>
          <Field label="Título del día" defaultValue={day.title} maxLength={60} placeholder="Ej. Inferior"
            onBlur={(e) => { const title = e.target.value.trim(); if (title !== day.title) void persist(async () => { await updateDay(day.id, { title }); setDay((d) => d && { ...d, title }) }) }} />
        </div>
        <div className="flex items-center gap-3">
          <SaveIndicator state={save} />
          <Button onClick={back} disabled={save.kind === 'saving'}>Listo</Button>
        </div>
      </div>
      {save.kind === 'failed' && (
        <Alert>
          <span className="flex flex-wrap items-center gap-3">No se guardó el último cambio. Revisa tu internet.
            <Button variant="secondary" onClick={() => void save.retry()}>Reintentar</Button></span>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_320px] items-start">
        <div className="flex flex-col gap-4 min-w-0">
          {day.blocks.map((block) => (
            <section key={block.id} aria-label={block.name}>
              <Card className="flex flex-col gap-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <h2 className="font-display text-xl font-bold">{block.name}</h2>
                  <div className="flex gap-1">
                    <Button variant="ghost" onClick={() => {
                      const name = window.prompt('Nuevo nombre del bloque', block.name)?.trim()
                      if (name && name !== block.name) void persist(async () => { await renameBlock(block.id, name); patchBlocks((bs) => bs.map((b) => (b.id === block.id ? { ...b, name } : b))) })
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
                              onClick={() => void persist(async () => { await removeItem(it.id); patchBlocks((bs) => bs.map((b) => ({ ...b, items: b.items.filter((x) => x.id !== it.id) }))) })}>✕</Button>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <SmallInput label="Series" name={it.exercise.name} type="number" min={1} max={20} value={it.sets ?? ''}
                            onCommit={(v) => { const sets = v === '' ? null : Math.min(20, Math.max(1, Number(v))); if (sets !== it.sets) void persist(async () => { await updateItem(it.id, { sets }); patchItem(it.id, { sets }) }) }} />
                          <SmallInput label={it.exercise.measure === 'time' ? 'Tiempo' : it.exercise.measure === 'distance' ? 'Distancia' : 'Reps'} name={it.exercise.name}
                            value={it.reps} placeholder={REPS_HINT[it.exercise.measure]} maxLength={20}
                            onCommit={(reps) => { if (reps !== it.reps) void persist(async () => { await updateItem(it.id, { reps }); patchItem(it.id, { reps }) }) }} />
                          <SmallInput label="Descanso (s)" name={it.exercise.name} type="number" min={0} max={1800} value={it.rest_sec ?? ''}
                            onCommit={(v) => { const rest_sec = v === '' ? null : Math.min(1800, Math.max(0, Number(v))); if (rest_sec !== it.rest_sec) void persist(async () => { await updateItem(it.id, { rest_sec }); patchItem(it.id, { rest_sec }) }) }} />
                          <SmallInput label="Nota" name={it.exercise.name} value={it.notes} maxLength={200} placeholder="Ej. RPE 8"
                            onCommit={(notes) => { if (notes !== it.notes) void persist(async () => { await updateItem(it.id, { notes }); patchItem(it.id, { notes }) }) }} />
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
              if (name) void persist(async () => { const b = await addBlock(day.id, name, day.blocks.length); patchBlocks((bs) => [...bs, b]); setTarget(b.id) })
            }}>+ Añadir bloque</Button>
            <Button variant="ghost" className="text-red-800 ml-auto" onClick={() => setConfirmDelete(true)}>Borrar día</Button>
          </div>
        </div>

        <aside aria-label="Banco de ejercicios" className="lg:sticky lg:top-4">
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
                    <Button variant="secondary" aria-label={`Añadir ${e.name}`} disabled={!target || save.kind === 'saving'} onClick={() => add(e)}>Añadir</Button>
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
          try { await deleteDay(day.id); back() } catch (e) { setConfirmDelete(false); setLoadError(null); window.alert(friendly(e)) } finally { setDeleting(false) }
        }} />
      <ConfirmDialog open={!!blockToDelete} title={`¿Quitar el bloque "${blockToDelete?.name}"?`}
        message="Se quitan también sus ejercicios de este día." confirmLabel="Quitar bloque"
        onCancel={() => setBlockToDelete(null)}
        onConfirm={() => {
          const b = blockToDelete!
          setBlockToDelete(null)
          void persist(async () => {
            await deleteBlock(b.id)
            patchBlocks((bs) => bs.filter((x) => x.id !== b.id))
            if (target === b.id) setTarget(day.blocks.find((x) => x.id !== b.id)?.id ?? '')
          })
        }} />
    </div>
  )
}

function SaveIndicator({ state }: { state: SaveState }) {
  if (state.kind === 'saving') return <Pill tone="neutral">Guardando…</Pill>
  if (state.kind === 'saved') return <Pill tone="ok">Cambios guardados ✓</Pill>
  if (state.kind === 'failed') return <Pill tone="error">Sin guardar</Pill>
  return null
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
