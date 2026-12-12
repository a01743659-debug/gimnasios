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
  const op = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(undefined)
  act(() => result.current.run('a', op))
  await waitFor(() => expect(result.current.status).toBe('failed'))
  act(() => result.current.retry())
  await waitFor(() => expect(result.current.status).toBe('saved'))
})
