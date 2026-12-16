import { act, fireEvent, render, screen } from '@testing-library/react'
import { IntervalTimer } from './IntervalTimer'
import { playSound } from '../lib/sounds'

vi.mock('../lib/sounds', () => ({ playSound: vi.fn(), unlockAudio: vi.fn() }))

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: false }); vi.mocked(playSound).mockClear() })
afterEach(() => vi.useRealTimers())

const time = () => screen.getByLabelText('Tiempo restante').textContent

test('cuenta preparar → trabajo por ejercicio y vuelta, y termina', async () => {
  render(<IntervalTimer title="Calentamiento" names={['JJ', 'Desplante']} config={{ work: 15, rest: 0, rounds: 2 }} onClose={() => {}} />)
  expect(screen.getByText('Prepárate')).toBeInTheDocument()
  expect(time()).toBe('0:05')
  act(() => { vi.advanceTimersByTime(5200) })
  expect(screen.getByText('Trabajo')).toBeInTheDocument()
  expect(screen.getByText('JJ')).toBeInTheDocument()
  act(() => { vi.advanceTimersByTime(15200) })
  expect(screen.getByText('Desplante')).toBeInTheDocument()
  act(() => { vi.advanceTimersByTime(15200) })
  expect(screen.getByText('JJ')).toBeInTheDocument()
  expect(screen.getByText('2/2')).toBeInTheDocument()
  act(() => { vi.advanceTimersByTime(15200) })
  act(() => { vi.advanceTimersByTime(15200) })
  expect(screen.getByText('¡Terminado!')).toBeInTheDocument()
})

test('en pausa el tiempo no avanza', async () => {
  render(<IntervalTimer title="Calentamiento" names={['JJ']} config={{ work: 15, rest: 0, rounds: 1 }} onClose={() => {}} />)
  act(() => { vi.advanceTimersByTime(6000) })
  fireEvent.click(screen.getByRole('button', { name: 'Pausar' }))
  const paused = time()
  act(() => { vi.advanceTimersByTime(10000) })
  expect(time()).toBe(paused)
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  act(() => { vi.advanceTimersByTime(2200) })
  expect(time()).not.toBe(paused)
})

test('suena 3-2-1 antes de cada cambio, empieza, descanso y terminado', () => {
  render(<IntervalTimer title="C" names={['JJ']} config={{ work: 5, rest: 5, rounds: 2 }} onClose={() => {}} />)
  for (let i = 0; i < 4; i++) act(() => { vi.advanceTimersByTime(5200) })
  const calls = vi.mocked(playSound).mock.calls.map((c) => c[0])
  const c3 = ['countdown', 'countdown', 'countdown']
  expect(calls).toEqual([...c3, 'start', ...c3, 'rest', ...c3, 'start', ...c3, 'finish'])
})

test('aunque el celular vaya lento, "empieza" suena una sola vez por cambio', () => {
  render(<IntervalTimer title="C" names={['JJ']} config={{ work: 5, rest: 0, rounds: 2 }} onClose={() => {}} />)
  act(() => { vi.advanceTimersByTime(5800) })
  const starts = vi.mocked(playSound).mock.calls.filter((c) => c[0] === 'start')
  expect(starts).toHaveLength(1)
  expect(screen.getByText('1/2')).toBeInTheDocument()
})
