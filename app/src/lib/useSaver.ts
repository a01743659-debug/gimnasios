// Guardado de marcas y pesos (plan L10): los cambios se guardan en orden, uno a la vez;
// si no hay señal quedan pendientes y se reintentan solos cuando vuelve la conexión.
import { useCallback, useEffect, useRef, useState } from 'react'

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'failed'
type Op = () => Promise<void>

export function useSaver() {
  const [status, setStatus] = useState<SaveStatus>('idle')
  const pending = useRef(new Map<string, Op>())
  const busy = useRef(false)

  const flush = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    setStatus('saving')
    const failedOps = new Set<Op>()
    // Recorre hasta vaciar: lo que llegue mientras se guarda también entra en esta vuelta.
    for (;;) {
      const next = [...pending.current].find(([, op]) => !failedOps.has(op))
      if (!next) break
      const [key, op] = next
      try {
        await op()
        if (pending.current.get(key) === op) pending.current.delete(key)
      } catch {
        failedOps.add(op)
      }
    }
    busy.current = false
    setStatus(pending.current.size ? 'failed' : 'saved')
  }, [])

  const run = useCallback((key: string, op: Op) => {
    pending.current.set(key, op)
    void flush()
  }, [flush])

  const retry = useCallback(() => { if (pending.current.size) void flush() }, [flush])

  useEffect(() => {
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [retry])

  return { status, run, retry }
}

