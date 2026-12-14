import { act, fireEvent, render, screen } from '@testing-library/react'
import { IntervalTimer } from './IntervalTimer'

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: false }))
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
