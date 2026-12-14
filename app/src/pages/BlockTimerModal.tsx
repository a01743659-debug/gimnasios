// El coach configura el temporizador por intervalos de un bloque (p. ej. 15 s × 3 vueltas).
import { useState } from 'react'
import type { BlockTimer, DayBlock } from '../lib/api'
import { Button, Field, Modal } from '../ui/ui'

const LIMITS = { work: [5, 600], rest: [0, 600], rounds: [1, 20] } as const

export function BlockTimerModal({ block, onSave, onClose }:
  { block: DayBlock; onSave: (t: BlockTimer) => void; onClose: () => void }) {
  const [work, setWork] = useState(String(block.timer_work_sec ?? 15))
  const [rest, setRest] = useState(String(block.timer_rest_sec || 0))
  const [rounds, setRounds] = useState(String(block.timer_rounds ?? 3))
  const [error, setError] = useState<string | null>(null)

  function save() {
    const w = Number(work), r = Number(rest), n = Number(rounds)
    const bad = (v: number, [min, max]: readonly [number, number]) => !Number.isInteger(v) || v < min || v > max
    if (bad(w, LIMITS.work)) return setError('El trabajo va de 5 a 600 segundos.')
    if (bad(r, LIMITS.rest)) return setError('El descanso va de 0 a 600 segundos.')
    if (bad(n, LIMITS.rounds)) return setError('Las vueltas van de 1 a 20.')
    onSave({ timer_work_sec: w, timer_rest_sec: r, timer_rounds: n })
  }

  const count = block.items.length
  return (
    <Modal open title={`Temporizador · ${block.name}`} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p className="text-muted text-[15px]">El alumno verá una cuenta regresiva para cada ejercicio del bloque{count ? ` (${count})` : ''}, en el orden de la lista.</p>
        <Field label="Trabajo por ejercicio (segundos)" type="number" inputMode="numeric" min={5} max={600} value={work} onChange={(e) => setWork(e.target.value)} />
        <Field label="Descanso entre ejercicios (segundos)" hint="0 = sin descanso" type="number" inputMode="numeric" min={0} max={600} value={rest} onChange={(e) => setRest(e.target.value)} />
        <Field label="Vueltas" type="number" inputMode="numeric" min={1} max={20} value={rounds} onChange={(e) => setRounds(e.target.value)} />
        {error && <p role="alert" className="text-red-800 text-[15px]">{error}</p>}
        <Button onClick={save}>Guardar temporizador</Button>
        {block.timer_work_sec != null && (
          <Button variant="ghost" className="text-red-800" onClick={() => onSave({ timer_work_sec: null, timer_rest_sec: 0, timer_rounds: null })}>Quitar temporizador</Button>
        )}
      </div>
    </Modal>
  )
}
