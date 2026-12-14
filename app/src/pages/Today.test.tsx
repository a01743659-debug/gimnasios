import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { DayFull } from '../lib/api'
import Today from './Today'

const api = vi.hoisted(() => ({
  teamToday: vi.fn(), getMyDay: vi.fn(), getMySession: vi.fn(), lastTimeByExercise: vi.fn(), startSession: vi.fn(),
  setItemChecked: vi.fn(), saveSet: vi.fn(), completeSession: vi.fn(), videoUrl: vi.fn(),
}))
vi.mock('../lib/api', async (orig) => ({ ...(await orig<typeof import('../lib/api')>()), ...api }))
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'alumna-1' } }) }))

const item = (id: string, name: string, position: number, sets = 3, reps = '10') => ({
  id, block_id: 'b1', exercise_id: `x-${id}`, position, sets, reps, rest_sec: 90, notes: '', archived: false,
  exercise: { name, measure: 'weight_reps' as const, video_path: null, notes: '' },
})
const NO_TIMER = { timer_work_sec: null, timer_rest_sec: 0, timer_rounds: null }
const day = (): DayFull => ({
  id: 'd1', coach_id: 'c', group_code: 'A', day: '2026-12-14', title: 'Inferior', notes: '',
  blocks: [{ id: 'b1', name: 'Principal', position: 0, ...NO_TIMER, items: [item('i1', 'Press de pecho', 0), item('i2', 'Sentadilla', 1)] }],
})

function open(path = '/hoy') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="/hoy" element={<Today />} /></Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  api.teamToday.mockResolvedValue('2026-12-14')
  api.getMyDay.mockResolvedValue(day())
  api.getMySession.mockResolvedValue(null)
  api.lastTimeByExercise.mockResolvedValue({})
  api.startSession.mockResolvedValue('s1')
  for (const f of [api.setItemChecked, api.saveSet, api.completeSession]) f.mockResolvedValue(undefined)
})

test('muestra la rutina de hoy con la indicación y lo que hizo la última vez', async () => {
  api.lastTimeByExercise.mockResolvedValue({ 'x-i1': [{ routine_item_id: 'old', set_number: 1, weight_kg: 40, reps: 10, duration_sec: null, distance_m: null }] })
  open()
  expect(await screen.findByRole('heading', { name: 'Inferior' })).toBeInTheDocument()
  expect(screen.getByText('Lunes 14 de diciembre')).toBeInTheDocument()
  expect(screen.getAllByText('3 series × 10 · descanso 90 s')).toHaveLength(2)
  expect(screen.getByText('Última vez: 40 kg × 10')).toBeInTheDocument()
  expect(api.lastTimeByExercise).toHaveBeenCalledWith('alumna-1', ['x-i1', 'x-i2'], undefined)
})

test('un bloque con temporizador lo ofrece y abre la cuenta regresiva con sus ejercicios', async () => {
  open()
  await screen.findByRole('heading', { name: 'Inferior' })
  expect(screen.queryByRole('button', { name: /Iniciar temporizador/ })).toBeNull()
  cleanup()
  api.getMyDay.mockResolvedValue({ ...day(), blocks: day().blocks.map((b) => ({ ...b, timer_work_sec: 15, timer_rest_sec: 0, timer_rounds: 3 })) })
  open()
  expect(await screen.findByText('15 s × 3 vueltas')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /Iniciar temporizador/ }))
  const timer = screen.getByRole('dialog', { name: 'Temporizador: Principal' })
  expect(within(timer).getByText('Prepárate')).toBeInTheDocument()
  expect(within(timer).getByText('Press de pecho')).toBeInTheDocument()
  expect(within(timer).getByText('1/3')).toBeInTheDocument()
  await userEvent.click(within(timer).getByRole('button', { name: 'Cerrar' }))
  expect(screen.queryByRole('dialog', { name: /Temporizador/ })).toBeNull()
})

test('marcar todo completa la sesión, creándola una sola vez', async () => {
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Marcar Press de pecho' }))
  await userEvent.click(screen.getByRole('button', { name: 'Marcar Sentadilla' }))
  expect(await screen.findByText('¡Sesión completada! Buen trabajo.')).toBeInTheDocument()
  await waitFor(() => expect(api.completeSession).toHaveBeenCalledWith('s1'))
  expect(api.startSession).toHaveBeenCalledTimes(1)
  expect(api.setItemChecked).toHaveBeenCalledWith('s1', 'i1', true)
  expect(api.setItemChecked).toHaveBeenCalledWith('s1', 'i2', true)
  expect(screen.getByRole('status', { name: 'Estado de guardado' })).toHaveTextContent('Guardado ✓')
})

test('al volver a entrar se conservan las marcas', async () => {
  api.getMySession.mockResolvedValue({ id: 's1', completed_at: null, checked: ['i1'], sets: [] })
  open()
  expect(await screen.findByRole('button', { name: 'Marcar Press de pecho' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('button', { name: 'Marcar Sentadilla' })).toHaveAttribute('aria-pressed', 'false')
  expect(screen.getByText('1 de 2 ejercicios hechos')).toBeInTheDocument()
})

test('anota el peso de cada serie y "Hecho · siguiente" marca y pasa al siguiente', async () => {
  open()
  await userEvent.click(await screen.findByRole('button', { name: /Press de pecho.*3 series/ }))
  expect(screen.getByRole('heading', { name: 'Press de pecho' })).toBeInTheDocument()
  // Las reps llegan prellenadas con el objetivo (10) y se pueden cambiar.
  expect(screen.getByLabelText('Reps serie 1')).toHaveValue('10')
  await userEvent.type(screen.getByLabelText('Peso (kg) serie 1'), '40')
  await userEvent.clear(screen.getByLabelText('Reps serie 1'))
  await userEvent.type(screen.getByLabelText('Reps serie 1'), '8')
  await userEvent.type(screen.getByLabelText('Peso (kg) serie 2'), '42,5')
  await userEvent.click(screen.getByRole('button', { name: 'Hecho · siguiente' }))
  expect(await screen.findByRole('heading', { name: 'Sentadilla' })).toBeInTheDocument()
  await waitFor(() => expect(api.setItemChecked).toHaveBeenCalledWith('s1', 'i1', true))
  expect(api.saveSet).toHaveBeenCalledWith('s1', 'i1', 1, { weight_kg: 40, reps: 8, duration_sec: null, distance_m: null })
  expect(api.saveSet).toHaveBeenCalledWith('s1', 'i1', 2, { weight_kg: 42.5, reps: 10, duration_sec: null, distance_m: null })
  // La serie 3 solo tenía las reps prellenadas: no se guarda nada.
  expect(api.saveSet.mock.calls.filter((c) => c[2] === 3)).toEqual([])
  expect(screen.getByRole('button', { name: 'Hecho' })).toBeInTheDocument()
})

test('un valor inválido se avisa en la serie y no se guarda', async () => {
  open('/hoy?e=i1')
  const kg = await screen.findByLabelText('Peso (kg) serie 1')
  await userEvent.type(kg, '1500')
  await userEvent.tab()
  expect(await screen.findByText('El peso máximo es 1000 kg.')).toBeInTheDocument()
  expect(kg).toHaveAttribute('aria-invalid', 'true')
  expect(api.saveSet).not.toHaveBeenCalled()
  await userEvent.clear(kg)
  await userEvent.type(kg, '100')
  await userEvent.tab()
  await waitFor(() => expect(api.saveSet).toHaveBeenCalledWith('s1', 'i1', 1, { weight_kg: 100, reps: 10, duration_sec: null, distance_m: null }))
  expect(screen.queryByText('El peso máximo es 1000 kg.')).toBeNull()
})

test('si el servidor rechaza un cambio lo explica, sin decir "Sin conexión"', async () => {
  api.saveSet.mockRejectedValueOnce(new Error('La rutina cambió o ya no tienes acceso a esto. Recarga la página.'))
  open('/hoy?e=i1')
  await userEvent.type(await screen.findByLabelText('Peso (kg) serie 1'), '50')
  await userEvent.tab()
  expect(await screen.findByText(/No se guardó el último cambio. La rutina cambió/)).toBeInTheDocument()
  expect(screen.getByRole('status', { name: 'Estado de guardado' })).toHaveTextContent('No se guardó')
  expect(screen.queryByText('Sin conexión')).toBeNull()
})

test('las series ya anotadas aparecen al abrir el ejercicio y borrar una la quita', async () => {
  api.getMySession.mockResolvedValue({ id: 's1', completed_at: null, checked: [], sets: [
    { routine_item_id: 'i1', set_number: 1, weight_kg: 40, reps: 10, duration_sec: null, distance_m: null },
  ] })
  open('/hoy?e=i1')
  const kg = await screen.findByLabelText('Peso (kg) serie 1')
  expect(kg).toHaveValue('40')
  await userEvent.clear(kg)
  await userEvent.clear(screen.getByLabelText('Reps serie 1'))
  await userEvent.tab()
  await waitFor(() => expect(api.saveSet).toHaveBeenLastCalledWith('s1', 'i1', 1, { weight_kg: null, reps: null, duration_sec: null, distance_m: null }))
  expect(api.startSession).not.toHaveBeenCalled()
})

test('sin señal avisa "Sin conexión" y se puede reintentar', async () => {
  api.startSession.mockRejectedValueOnce(new Error('Failed to fetch'))
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Marcar Press de pecho' }))
  const status = screen.getByRole('status', { name: 'Estado de guardado' })
  expect(await within(status).findByText('Sin conexión')).toBeInTheDocument()
  await userEvent.click(within(status).getByRole('button', { name: 'Reintentar' }))
  await waitFor(() => expect(status).toHaveTextContent('Guardado ✓'))
  expect(api.setItemChecked).toHaveBeenCalledWith('s1', 'i1', true)
})

test('terminar antes de marcar todo pide confirmación', async () => {
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Marcar Press de pecho' }))
  await userEvent.click(screen.getByRole('button', { name: 'Terminar sesión' }))
  const dialog = screen.getByRole('dialog')
  expect(within(dialog).getByText(/Te falta 1 ejercicio/)).toBeInTheDocument()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Terminar sesión' }))
  await waitFor(() => expect(api.completeSession).toHaveBeenCalledWith('s1'))
})

test('sábado sin rutina es día de descanso; entre semana avisa que falta publicarla', async () => {
  api.teamToday.mockResolvedValue('2026-12-12')
  api.getMyDay.mockResolvedValue(null)
  open()
  expect(await screen.findByText('Hoy es día de descanso')).toBeInTheDocument()
})

test('entre semana sin rutina avisa que el coach aún no la publica', async () => {
  api.getMyDay.mockResolvedValue(null)
  open()
  expect(await screen.findByText('Aún no hay rutina para hoy')).toBeInTheDocument()
})

test('sin señal muestra la última rutina guardada, en solo lectura', async () => {
  api.getMySession.mockResolvedValue({ id: 's1', completed_at: null, checked: ['i1'], sets: [] })
  open()
  await screen.findByRole('heading', { name: 'Inferior' })
  cleanup()
  api.teamToday.mockRejectedValue(new Error('Failed to fetch'))
  open()
  expect(await screen.findByText(/Sin conexión: estás viendo la última versión guardada/)).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Inferior' })).toBeInTheDocument()
  const press = screen.getByRole('button', { name: 'Marcar Press de pecho' })
  expect(press).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('button', { name: 'Marcar Sentadilla' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: /Sentadilla.*3 series/ }))
  expect(screen.getByLabelText('Peso (kg) serie 1')).toHaveAttribute('readonly')
  expect(screen.queryByRole('button', { name: /Hecho/ })).not.toBeInTheDocument()
  expect(api.setItemChecked).not.toHaveBeenCalled()
})

test('sin señal y sin copia guardada avisa el error', async () => {
  api.teamToday.mockRejectedValue(new Error('Failed to fetch'))
  open()
  expect(await screen.findByText('No se pudo cargar tu rutina')).toBeInTheDocument()
})

test('un error del servidor (no de señal) no muestra la copia guardada', async () => {
  open()
  await screen.findByRole('heading', { name: 'Inferior' })
  cleanup()
  api.teamToday.mockRejectedValue(new Error('permission denied'))
  open()
  expect(await screen.findByText('No se pudo cargar tu rutina')).toBeInTheDocument()
})
