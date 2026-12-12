// Banco de ejercicios del coach: crear, editar, buscar, archivar y ponerles video.
import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { createExercise, friendly, listExercises, myVideoUsage, setExerciseVideo, updateExercise, videoUrl, VIDEO_QUOTA_BYTES, type Exercise } from '../lib/api'
import type { Measure } from '../lib/types'
import { VIDEO_REJECT_MESSAGES } from '../lib/videoPlan'
import { Alert, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, Loading, PageTitle, Pill } from '../ui/ui'

export const MEASURE_LABEL: Record<Measure, string> = {
  weight_reps: 'Peso y repeticiones',
  reps: 'Solo repeticiones',
  time: 'Tiempo',
  distance: 'Distancia',
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const mb = (bytes: number) => `${Math.round(bytes / (1024 * 1024))} MB`

export default function Exercises() {
  const [items, setItems] = useState<Exercise[] | null>(null)
  const [usage, setUsage] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  // Guardamos el id, no el objeto: así el editor siempre ve los datos recién cargados (p. ej. el video nuevo).
  const [editing, setEditing] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoadError(null)
    try {
      const [list, used] = await Promise.all([listExercises(), myVideoUsage()])
      setItems(list); setUsage(used)
    } catch (e) { setLoadError(friendly(e)) }
  }, [])
  useEffect(() => { void load() }, [load])

  const visible = useMemo(() => {
    const q = fold(query.trim())
    return (items ?? []).filter((e) => !e.archived && (!q || fold(e.name).includes(q)))
  }, [items, query])

  function saved(e: Exercise) {
    setItems((list) => {
      const rest = (list ?? []).filter((x) => x.id !== e.id)
      return [...rest, e].sort((a, b) => a.name.localeCompare(b.name, 'es'))
    })
  }

  const current = items?.find((e) => e.id === editing) ?? null

  if (loadError) return <ErrorState title="No pudimos cargar tus ejercicios" message={loadError} onRetry={load} />
  if (!items) return <Loading label="Cargando ejercicios…" />

  return (
    <div className="max-w-4xl flex flex-col gap-4">
      <div className="flex flex-wrap justify-between items-start gap-3">
        <PageTitle sub={<>Videos: {mb(usage)} de {mb(VIDEO_QUOTA_BYTES)}</>}>Banco de ejercicios</PageTitle>
        <Button onClick={() => setEditing('new')}>Nuevo ejercicio</Button>
      </div>

      {editing && (editing === 'new' || current) && (
        <Editor key={editing} exercise={current}
          onClose={() => setEditing(null)}
          onSaved={(e) => { saved(e); if (editing === 'new') setEditing(e.id) }}
          onVideo={async () => { setUsage(await myVideoUsage().catch(() => usage)); const fresh = await listExercises().catch(() => null); if (fresh) setItems(fresh) }} />
      )}

      {items.some((e) => !e.archived) && (
        <Field label="Buscar ejercicio" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
      )}

      {items.filter((e) => !e.archived).length === 0 ? (
        <EmptyState title="Aún no tienes ejercicios" message="Agrega los ejercicios que usas en tus rutinas. Luego los eliges al armar cada día." />
      ) : visible.length === 0 ? (
        <p className="text-muted">Ningún ejercicio coincide con "{query}".</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {visible.map((e) => (
            <article key={e.id}>
              <Card className="flex justify-between items-start gap-3 h-full">
                <div className="flex flex-col gap-1.5 min-w-0">
                  <h3 className="font-semibold text-[17px]">{e.name}</h3>
                  <div className="flex flex-wrap gap-1.5">
                    <Pill>{MEASURE_LABEL[e.measure]}</Pill>
                    {e.video_path ? <Pill tone="ok">Con video</Pill> : <Pill>Sin video</Pill>}
                  </div>
                </div>
                <Button variant="secondary" onClick={() => setEditing(e.id)}>Editar</Button>
              </Card>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}

function Editor({ exercise, onClose, onSaved, onVideo }:
  { exercise: Exercise | null; onClose: () => void; onSaved: (e: Exercise) => void; onVideo: () => Promise<void> }) {
  const { profile } = useAuth()
  const [name, setName] = useState(exercise?.name ?? '')
  const [measure, setMeasure] = useState<Measure>(exercise?.measure ?? 'weight_reps')
  const [notes, setNotes] = useState(exercise?.notes ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(null)
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const ids = { measure: useId(), notes: useId(), file: useId() }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) { setMsg({ tone: 'error', text: 'Escribe el nombre del ejercicio.' }); return }
    setBusy(true); setMsg(null)
    try {
      if (exercise) {
        await updateExercise(exercise.id, { name: name.trim(), measure, notes: notes.trim() })
        onSaved({ ...exercise, name: name.trim(), measure, notes: notes.trim() })
        setMsg({ tone: 'ok', text: 'Guardado ✓' })
      } else {
        onSaved(await createExercise({ name, measure, notes }))
      }
    } catch (err) { setMsg({ tone: 'error', text: friendly(err) }) } finally { setBusy(false) }
  }

  async function upload(file: File) {
    if (!exercise || !profile) return
    setBusy(true); setMsg({ tone: 'info', text: 'Preparando video… 0%' })
    try {
      // Se carga solo al subir un video: la librería pesa y el alumno nunca la necesita.
      const { prepareVideo } = await import('../lib/compressVideo')
      const ready = await prepareVideo(file, (p) => setMsg({ tone: 'info', text: `Preparando video… ${Math.round(p * 100)}%` }))
      if (!ready.ok) {
        const reason = ready.plan.reason as keyof typeof VIDEO_REJECT_MESSAGES
        setMsg({ tone: 'error', text: VIDEO_REJECT_MESSAGES[reason] ?? 'No pudimos usar ese video.' })
        return
      }
      setMsg({ tone: 'info', text: 'Subiendo video…' })
      await setExerciseVideo(profile.id, exercise.id, ready.blob)
      setPreview(null)
      await onVideo()
      setMsg({ tone: 'ok', text: `Video guardado ✓ (${mb(ready.blob.size)}${ready.compressed ? ', comprimido' : ''})` })
    } catch (err) { setMsg({ tone: 'error', text: friendly(err) }) } finally { setBusy(false) }
  }

  async function archive() {
    setBusy(true)
    try {
      await updateExercise(exercise!.id, { archived: true })
      onSaved({ ...exercise!, archived: true })
      onClose()
    } catch (err) { setMsg({ tone: 'error', text: friendly(err) }); setConfirmArchive(false) } finally { setBusy(false) }
  }

  return (
    <Card className="flex flex-col gap-4 border-brand/40">
      <div className="flex justify-between items-center gap-3">
        <h2 className="font-display text-xl font-bold">{exercise ? 'Editar ejercicio' : 'Nuevo ejercicio'}</h2>
        <Button variant="ghost" onClick={onClose}>Cerrar</Button>
      </div>
      <form onSubmit={save} className="flex flex-col gap-4" noValidate>
        <Field label="Nombre" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor={ids.measure} className="text-sm font-semibold">¿Cómo se mide?</label>
          <select id={ids.measure} value={measure} onChange={(e) => setMeasure(e.target.value as Measure)}
            className="min-h-11 px-3 rounded-xl border border-line bg-white text-[16px]">
            {Object.entries(MEASURE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={ids.notes} className="text-sm font-semibold">Indicaciones (opcional)</label>
          <textarea id={ids.notes} value={notes} maxLength={1000} rows={3} onChange={(e) => setNotes(e.target.value)}
            className="px-3 py-2 rounded-xl border border-line bg-white text-[16px]" placeholder="Ej. espalda recta, baja lento" />
        </div>
        <Button type="submit" busy={busy && !msg?.text.startsWith('Preparando') && !msg?.text.startsWith('Subiendo')} disabled={busy} className="self-start">Guardar</Button>
      </form>

      {exercise && (
        <section className="flex flex-col gap-3 border-t border-line pt-4">
          <h3 className="font-semibold">Video</h3>
          {exercise.video_path && (
            preview
              ? <video src={preview} controls playsInline muted className="w-full max-w-sm max-h-[60vh] object-contain rounded-xl bg-black" />
              : <Button variant="secondary" className="self-start" onClick={async () => {
                  try { setPreview(await videoUrl(exercise.video_path!)) } catch (err) { setMsg({ tone: 'error', text: friendly(err) }) }
                }}>Ver video</Button>
          )}
          <div>
            <label htmlFor={ids.file} className={`inline-flex min-h-11 items-center px-4 rounded-xl font-semibold border border-line bg-white cursor-pointer ${busy ? 'opacity-50 pointer-events-none' : ''}`}>
              {exercise.video_path ? 'Cambiar video' : 'Subir video'}
            </label>
            <input id={ids.file} type="file" accept="video/*" className="sr-only" disabled={busy}
              aria-label={exercise.video_path ? 'Cambiar video' : 'Subir video'}
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f) }} />
          </div>
          <p className="text-[13px] text-muted">Hasta 60 segundos. Se guarda sin sonido y solo lo ven tus alumnos.</p>
        </section>
      )}

      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      {exercise && (
        <>
          <Button variant="ghost" className="self-start text-red-800" disabled={busy} onClick={() => setConfirmArchive(true)}>Archivar</Button>
          <ConfirmDialog open={confirmArchive} busy={busy} title={`¿Archivar "${exercise.name}"?`}
            message="Ya no aparecerá para elegirlo en nuevas rutinas. Las rutinas y el historial donde ya se usó no cambian."
            confirmLabel="Archivar" onConfirm={archive} onCancel={() => setConfirmArchive(false)} />
        </>
      )}
    </Card>
  )
}
