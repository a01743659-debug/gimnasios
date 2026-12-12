// Indicador de guardado (plan L10), igual en la rutina del alumno y en el editor del coach.
import type { SaveStatus } from '../lib/useSaver'
import { Alert, Button, Pill } from './ui'

export function SaveStatusPill({ status, onRetry, savedText = 'Guardado ✓' }: { status: SaveStatus; onRetry: () => void; savedText?: string }) {
  return (
    <span role="status" aria-label="Estado de guardado" className="flex items-center gap-1">
      {status === 'saving' && <Pill>Guardando…</Pill>}
      {status === 'saved' && <Pill tone="ok">{savedText}</Pill>}
      {status === 'failed' && <>
        <Pill tone="error">Sin conexión</Pill>
        <Button variant="ghost" className="px-2" onClick={onRetry}>Reintentar</Button>
      </>}
      {status === 'rejected' && <Pill tone="error">No se guardó</Pill>}
    </span>
  )
}

/** El servidor rechazó un cambio: se dice por qué (no es falta de señal, reintentar no sirve). */
export function SaveRejected({ message }: { message: string | null }) {
  return message ? <Alert>No se guardó el último cambio. {message}</Alert> : null
}
