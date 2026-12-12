// Un ejercicio de la rutina de hoy (docs/diseno.md: "Ejercicio"): video, notas, "Última vez" y
// una fila por serie. "Hecho · siguiente" marca el ejercicio y pasa al que sigue.
import { useEffect, useRef, useState } from 'react'
import { friendly, type DayItem, type SetLog, type SetValues } from '../lib/api'
import type { Measure } from '../lib/types'
import type { SaveStatus } from '../lib/useSaver'
import { videoSrc } from '../lib/videoCache'
import { checkSetInput, fieldTexts, formatLast, prescription, SET_FIELDS, targetReps, toSetValues } from '../lib/workout'
import { SaveRejected, SaveStatusPill } from '../ui/SaveStatusPill'
import { Alert, Button, Card } from '../ui/ui'

export function ExerciseView({ item, block, done, sets, last, hasNext, status, rejected, onRetry, onSet, onDone, onUncheck, onBack, readOnly }: {
  item: DayItem; block: string; done: boolean; sets: SetLog[]; last: SetLog[]; hasNext: boolean; readOnly: boolean
  status: SaveStatus; rejected: string | null; onRetry: () => void
  onSet: (n: number, v: SetValues) => void; onDone: () => void; onUncheck: () => void; onBack: () => void
}) {
  const measure = item.exercise.measure
  const logged = Math.max(0, ...sets.map((s) => s.set_number))
  const [rows, setRows] = useState(Math.min(20, Math.max(item.sets ?? 1, logged, 1)))
  const [video, setVideo] = useState<{ url?: string; error?: string; loading?: boolean }>({})
  const prev = formatLast(measure, last)

  async function showVideo() {
    setVideo({ loading: true })
    try { setVideo({ url: await videoSrc(item.exercise.video_path!) }) } catch (e) { setVideo({ error: friendly(e) }) }
  }
  useEffect(() => () => { if (video.url?.startsWith('blob:')) URL.revokeObjectURL(video.url) }, [video.url])

  // Al tocar "Hecho" el campo con foco se guarda primero (su onBlur corre antes que el click).
  return (
    <div className="flex flex-col gap-4 pb-4">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onBack} className="min-h-11 -ml-1 px-1 font-semibold text-brand-dark cursor-pointer">‹ Rutina de hoy</button>
        <SaveStatusPill status={status} onRetry={onRetry} />
      </div>
      <SaveRejected message={rejected} />
      <div>
        <p className="text-[14px] text-muted">{block}</p>
        <h1 className="font-display text-3xl font-bold leading-tight">{item.exercise.name}</h1>
        {prescription(item) && <p className="text-lg mt-1">{prescription(item)}</p>}
      </div>

      {item.exercise.video_path && (
        video.url
          ? <video src={video.url} controls playsInline autoPlay muted className="w-full max-h-[50vh] object-contain bg-black rounded-2xl" />
          : <Button variant="secondary" busy={video.loading} onClick={showVideo}>Ver video</Button>
      )}
      {video.error && <Alert>{video.error}</Alert>}

      {(item.exercise.notes || item.notes) && (
        <Card className="flex flex-col gap-1 text-[15px]">
          {item.exercise.notes && <p>{item.exercise.notes}</p>}
          {item.notes && <p><span className="font-semibold">Nota del coach:</span> {item.notes}</p>}
        </Card>
      )}

      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap justify-between items-baseline gap-x-3">
          <h2 className="font-display text-lg font-bold">Series</h2>
          {prev && <p className="text-[14px] text-muted">Última vez: {prev}</p>}
        </div>
        {Array.from({ length: rows }, (_, i) => i + 1).map((n) => (
          <SetRow key={n} n={n} measure={measure} readOnly={readOnly} saved={sets.find((s) => s.set_number === n)}
            target={measure === 'weight_reps' ? targetReps(item.reps) : ''}
            hint={last.find((s) => s.set_number === n)} onCommit={(v) => onSet(n, v)} />
        ))}
        {rows < 20 && !readOnly && <Button variant="ghost" className="self-start" onClick={() => setRows(rows + 1)}>+ Serie</Button>}
      </Card>

      {readOnly
        ? <Button className="min-h-14 text-lg" variant="secondary" onClick={onBack}>Volver a la rutina</Button>
        : <Button className="min-h-14 text-lg" onClick={onDone}>
            {done ? (hasNext ? 'Siguiente' : 'Volver a la rutina') : hasNext ? 'Hecho · siguiente' : 'Hecho'}
          </Button>}
      {done && !readOnly && <Button variant="ghost" onClick={onUncheck}>Desmarcar como hecho</Button>}
    </div>
  )
}

/** Una serie. Las reps llegan prellenadas con el objetivo (plan D14); solo se guarda si cambió algo. */
function SetRow({ n, measure, saved, hint, target, onCommit, readOnly }: {
  n: number; measure: Measure; saved?: SetLog; hint?: SetLog; target: string; onCommit: (v: SetValues) => void; readOnly: boolean
}) {
  const first = useRef<HTMLInputElement>(null)
  const second = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const labels = SET_FIELDS[measure]
  const initial: [string, string] = saved ? fieldTexts(measure, saved) : ['', target]
  const placeholders = fieldTexts(measure, hint)
  const errorId = `serie-${n}-error`

  function commit() {
    const a = first.current?.value ?? ''
    const b = second.current?.value ?? ''
    const issue = checkSetInput(measure, a, b)
    setProblem(issue)
    if (issue) return
    const v = toSetValues(measure, a, b)
    if (JSON.stringify(v) !== JSON.stringify(toSetValues(measure, ...initial))) onCommit(v)
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-end gap-2">
        <span className="w-16 shrink-0 pb-3 text-[14px] font-semibold text-muted">Serie {n}</span>
        {labels.map((label, i) => (
          <label key={label} className="flex-1 min-w-0 flex flex-col gap-1 text-[13px] text-muted">
            <span className={n > 1 ? 'sr-only' : ''}>{label}</span>
            <input ref={i === 0 ? first : second} aria-label={`${label} serie ${n}`}
              inputMode={measure === 'weight_reps' && i === 0 ? 'decimal' : 'numeric'}
              aria-invalid={problem ? true : undefined} aria-describedby={problem ? errorId : undefined}
              readOnly={readOnly} defaultValue={initial[i]} placeholder={placeholders[i]} onBlur={commit}
              className={`min-h-12 w-full rounded-xl border bg-white px-3 text-[17px] text-ink focus:outline-2 focus:outline-brand ${problem ? 'border-red-700' : 'border-line'}`} />
          </label>
        ))}
      </div>
      {problem && <p id={errorId} role="alert" className="ml-18 text-[14px] text-red-800">{problem}</p>}
    </div>
  )
}
