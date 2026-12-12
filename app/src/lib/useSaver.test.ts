import { act, renderHook, waitFor } from '@testing-library/react'
import { useSaver } from './useSaver'

test('guarda y avisa "guardado"', async () => {
  const { result } = renderHook(() => useSaver())
  const op = vi.fn().mockResolvedValue(undefined)
  act(() => result.current.run('a', op))
  await waitFor(() => expect(result.current.status).toBe('saved'))
  expect(op).toHaveBeenCalledTimes(1)
})

test('si falla queda "sin guardar" y se reintenta solo al volver la conexión', async () => {
  const { result } = renderHook(() => useSaver())
  const op = vi.fn().mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValue(undefined)
  act(() => result.current.run('a', op))
  await waitFor(() => expect(result.current.status).toBe('failed'))
  act(() => { window.dispatchEvent(new Event('online')) })
  await waitFor(() => expect(result.current.status).toBe('saved'))
  expect(op).toHaveBeenCalledTimes(2)
})

test('del mismo campo solo se guarda el último valor pendiente, y en orden', async () => {
  const { result } = renderHook(() => useSaver())
  const calls: string[] = []
  let release!: () => void
  const slow = () => new Promise<void>((r) => { calls.push('first'); release = r })
  act(() => result.current.run('x', slow))
  act(() => result.current.run('y', async () => { calls.push('y1') }))
  act(() => result.current.run('y', async () => { calls.push('y2') }))
  await waitFor(() => expect(calls).toEqual(['first']))
  await act(async () => release())
  await waitFor(() => expect(result.current.status).toBe('saved'))
  expect(calls).toEqual(['first', 'y2'])
})

test('reintentar a mano vuelve a correr lo que falló', async () => {
  const { result } = renderHook(() => useSaver())
  const op = vi.fn().mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValue(undefined)
  act(() => result.current.run('a', op))
  await waitFor(() => expect(result.current.status).toBe('failed'))
  act(() => result.current.retry())
  await waitFor(() => expect(result.current.status).toBe('saved'))
})

test('si el servidor rechaza el dato no lo confunde con falta de señal, no lo reintenta y se recupera', async () => {
  const { result } = renderHook(() => useSaver())
  const bad = vi.fn().mockRejectedValue(new Error('new row violates check constraint "set_logs_weight_kg_check"'))
  act(() => result.current.run('peso1', bad))
  await waitFor(() => expect(result.current.status).toBe('rejected'))
  act(() => { window.dispatchEvent(new Event('online')) })
  act(() => result.current.retry())
  expect(bad).toHaveBeenCalledTimes(1)
  act(() => result.current.run('peso2', vi.fn().mockResolvedValue(undefined)))
  await waitFor(() => expect(result.current.status).toBe('saved'))
})

test('con cambios sin guardar, el navegador pide confirmar antes de cerrar', async () => {
  const { result } = renderHook(() => useSaver())
  act(() => result.current.run('a', vi.fn().mockRejectedValue(new Error('Failed to fetch'))))
  await waitFor(() => expect(result.current.status).toBe('failed'))
  const ev = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(ev)
  expect(ev.defaultPrevented).toBe(true)
})
