import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { DayFull, Exercise } from '../lib/api'
import DayEditor from './DayEditor'

const api = vi.hoisted(() => ({
  getDay: vi.fn(), listExercises: vi.fn(), updateDay: vi.fn(), deleteDay: vi.fn(), addBlock: vi.fn(),
  renameBlock: vi.fn(), deleteBlock: vi.fn(), addItem: vi.fn(), updateItem: vi.fn(), removeItem: vi.fn(),
}))
vi.mock('../lib/api', async (orig) => ({ ...(await orig<typeof import('../lib/api')>()), ...api }))

const squat: Exercise = { id: 'x1', name: 'Sentadilla trasera', measure: 'weight_reps', notes: '', video_path: 'c/x1.mp4', video_bytes: 1, archived: false }
const plank: Exercise = { id: 'x2', name: 'Plancha', measure: 'time', notes: '', video_path: null, video_bytes: null, archived: false }
const item = (id: string, ex: Exercise, position: number) => ({
  id, block_id: 'b2', exercise_id: ex.id, position, sets: 4, reps: '6', rest_sec: 120, notes: '', archived: false,
  exercise: { name: ex.name, measure: ex.measure, video_path: ex.video_path, notes: '' },
})
const NO_TIMER = { timer_work_sec: null, timer_rest_sec: 0, timer_rounds: null }
const day = (): DayFull => ({
  id: 'd1', coach_id: 'c', group_code: 'A', day: '2026-12-14', title: 'Inferior', notes: '',
  blocks: [
    { id: 'b1', name: 'Calentamiento', position: 0, ...NO_TIMER, items: [] },
    { id: 'b2', name: 'Principal', position: 1, ...NO_TIMER, items: [item('i1', squat, 0)] },
  ],
})

function open() {
  render(
    <MemoryRouter initialEntries={['/semana/dia/d1']}>
      <Routes>
        <Route path="/semana/dia/:id" element={<DayEditor />} />
        <Route path="/semana" element={<p>Semana</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  api.getDay.mockResolvedValue(day())
  api.listExercises.mockResolvedValue([squat, plank])
})

test('muestra el día, sus bloques y ejercicios', async () => {
  open()
  expect(await screen.findByText(/lunes 14 de diciembre · grupo a · clase/i)).toBeInTheDocument()
  expect(screen.getByLabelText('Título del día')).toHaveValue('Inferior')
  const principal = screen.getByRole('region', { name: 'Principal' })
  expect(within(principal).getByText('Sentadilla trasera')).toBeInTheDocument()
})

test('añadir un ejercicio del banco lo pone al final del bloque elegido', async () => {
  api.addItem.mockResolvedValue(item('i2', plank, 1))
  open()
  await screen.findByRole('region', { name: 'Principal' })
  await userEvent.selectOptions(screen.getByLabelText('Añadir a'), 'b2')
  const bank = screen.getByRole('complementary', { name: /banco de ejercicios/i })
  await userEvent.click(within(bank).getByRole('button', { name: 'Añadir Plancha' }))
  expect(api.addItem).toHaveBeenCalledWith('b2', 'x2', 1)
  expect(within(screen.getByRole('region', { name: 'Principal' })).getByText('Plancha')).toBeInTheDocument()
})

test('cambiar las series se guarda al salir del campo y lo confirma', async () => {
  api.updateItem.mockResolvedValue(undefined)
  open()
  const series = await screen.findByLabelText('Series de Sentadilla trasera')
  await userEvent.clear(series)
  await userEvent.type(series, '5')
  await userEvent.tab()
  expect(api.updateItem).toHaveBeenCalledWith('i1', { sets: 5 })
  expect(await screen.findByText(/cambios guardados/i)).toBeInTheDocument()
})

test('si un cambio no se guarda, lo dice y deja reintentar', async () => {
  api.updateDay.mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValue(undefined)
  open()
  const title = await screen.findByLabelText('Título del día')
  await userEvent.clear(title)
  await userEvent.type(title, 'Pierna')
  await userEvent.tab()
  expect(await screen.findByRole('alert')).toHaveTextContent(/no se guardó/i)
  await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
  expect(api.updateDay).toHaveBeenLastCalledWith('d1', { title: 'Pierna' })
  expect(await screen.findByText(/cambios guardados/i)).toBeInTheDocument()
})

test('un cambio que falló no queda oculto si después otro sí se guarda', async () => {
  api.updateDay.mockRejectedValue(new Error('Failed to fetch'))
  api.updateItem.mockResolvedValue(undefined)
  open()
  const title = await screen.findByLabelText('Título del día')
  await userEvent.clear(title)
  await userEvent.type(title, 'Pierna')
  await userEvent.tab()
  expect(await screen.findByRole('alert')).toHaveTextContent(/no se guardó/i)
  const series = screen.getByLabelText('Series de Sentadilla trasera')
  await userEvent.clear(series)
  await userEvent.type(series, '5')
  await userEvent.tab()
  await waitFor(() => expect(api.updateItem).toHaveBeenCalledWith('i1', { sets: 5 }))
  expect(screen.getByRole('alert')).toHaveTextContent(/no se guardó/i)
  expect(screen.queryByText(/cambios guardados/i)).toBeNull()
})

test('si el servidor rechaza un cambio, dice por qué y no ofrece reintentar', async () => {
  api.updateDay.mockRejectedValueOnce(new Error('El texto es demasiado largo.'))
  open()
  const title = await screen.findByLabelText('Título del día')
  await userEvent.clear(title)
  await userEvent.type(title, 'Pierna')
  await userEvent.tab()
  expect(await screen.findByRole('alert')).toHaveTextContent('No se guardó el último cambio. El texto es demasiado largo.')
  expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull()
})

test('borrar el día pide confirmación y regresa a la semana', async () => {
  api.deleteDay.mockResolvedValue(undefined)
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Borrar día' }))
  expect(api.deleteDay).not.toHaveBeenCalled()
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Borrar día' }))
  expect(api.deleteDay).toHaveBeenCalledWith('d1')
  expect(await screen.findByText('Semana')).toBeInTheDocument()
})
