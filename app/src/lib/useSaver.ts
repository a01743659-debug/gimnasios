// Guardado de marcas y pesos (plan L10): los cambios se guardan en orden, uno a la vez;
// si no hay señal quedan pendientes y se reintentan solos cuando vuelve la conexión.
// Si el servidor RECHAZA un cambio (valor fuera de rango, ejercicio que ya no existe), no se
// reintenta: se descarta y se avisa aparte ('rejected'), sin confundirlo con falta de señal.
import { useCallback, useEffect, useRef, useState } from 'react'
import { isOffline } from './offline'

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'failed' | 'rejected'
type Op = () => Promise<void>

export function useSaver() {
  const [status, setStatus] = useState<SaveStatus>('idle')
  /** Por qué el servidor rechazó el último cambio (solo con status 'rejected'). */
  const [error, setError] = useState<string | null>(null)
  const pending = useRef(new Map<string, Op>())
  const busy = useRef(false)

  const flush = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    setStatus('saving')
    const failedOps = new Set<Op>()
    let rejected: string | null = null
    // Recorre hasta vaciar: lo que llegue mientras se guarda también entra en esta vuelta.
    for (;;) {
      const next = [...pending.current].find(([, op]) => !failedOps.has(op))
      if (!next) break
      const [key, op] = next
      try {
        await op()
        if (pending.current.get(key) === op) pending.current.delete(key)
      } catch (e) {
        if (isOffline(e)) failedOps.add(op)
        else {
          rejected = e instanceof Error ? e.message : String(e)
          if (pending.current.get(key) === op) pending.current.delete(key)
        }
      }
    }
    busy.current = false
    setError(rejected)
    setStatus(pending.current.size ? 'failed' : rejected ? 'rejected' : 'saved')
  }, [])

  const run = useCallback((key: string, op: Op) => {
    pending.current.set(key, op)
    void flush()
  }, [flush])

  const retry = useCallback(() => { if (pending.current.size) void flush() }, [flush])

  useEffect(() => {
    // Si hay cambios sin guardar, el navegador pregunta antes de cerrar la pestaña.
    const warn = (e: BeforeUnloadEvent) => { if (pending.current.size) e.preventDefault() }
    window.addEventListener('online', retry)
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('online', retry)
      window.removeEventListener('beforeunload', warn)
    }
  }, [retry])

  return { status, error, run, retry }
}

