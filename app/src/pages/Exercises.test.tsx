import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Exercise } from '../lib/api'
import Exercises from './Exercises'

const api = vi.hoisted(() => ({
  listExercises: vi.fn(), createExercise: vi.fn(), updateExercise: vi.fn(),
  myVideoUsage: vi.fn(), setExerciseVideo: vi.fn(), videoUrl: vi.fn(),
}))
vi.mock('../lib/api', async (orig) => ({ ...(await orig<typeof import('../lib/api')>()), ...api }))
const video = vi.hoisted(() => ({ prepareVideo: vi.fn() }))
vi.mock('../lib/compressVideo', () => video)
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'coach-1' } }) }))

const press: Exercise = { id: 'e1', name: 'Press de pecho', measure: 'weight_reps', notes: '', video_path: null, video_bytes: null, archived: false }
const plank: Exercise = { id: 'e2', name: 'Plancha', measure: 'time', notes: 'Espalda recta', video_path: 'coach-1/e2.mp4', video_bytes: 3_000_000, archived: false }

beforeEach(() => {
  vi.clearAllMocks()
  api.myVideoUsage.mockResolvedValue(3_000_000)
})

test('sin ejercicios explica qué hacer; al crear uno aparece en la lista', async () => {
  api.listExercises.mockResolvedValueOnce([]).mockResolvedValue([press])
  api.createExercise.mockResolvedValue(press)
  render(<Exercises />)
  expect(await screen.findByText(/aún no tienes ejercicios/i)).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: /nuevo ejercicio/i }))
  await userEvent.type(screen.getByLabelText('Nombre'), '  Press de pecho ')
  await userEvent.selectOptions(screen.getByLabelText(/cómo se mide/i), 'weight_reps')
  await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))

  expect(api.createExercise).toHaveBeenCalledWith({ name: '  Press de pecho ', measure: 'weight_reps', notes: '' })
  expect(await screen.findByRole('heading', { name: 'Press de pecho' })).toBeInTheDocument()
})

test('no guarda un ejercicio sin nombre', async () => {
  api.listExercises.mockResolvedValue([])
  render(<Exercises />)
  await userEvent.click(await screen.findByRole('button', { name: /nuevo ejercicio/i }))
  await userEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(api.createExercise).not.toHaveBeenCalled()
  expect(screen.getByRole('alert')).toHaveTextContent(/escribe el nombre/i)
})

test('el buscador filtra sin importar acentos ni mayúsculas', async () => {
  api.listExercises.mockResolvedValue([press, plank])
  render(<Exercises />)
  await screen.findByRole('heading', { name: 'Plancha' })
  await userEvent.type(screen.getByLabelText(/buscar/i), 'PRÉSS')
  expect(screen.getByRole('heading', { name: 'Press de pecho' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Plancha' })).toBeNull()
})

test('muestra cuánto espacio de video lleva usado el coach', async () => {
  api.listExercises.mockResolvedValue([plank])
  render(<Exercises />)
  expect(await screen.findByText(/3 MB de 300 MB/i)).toBeInTheDocument()
})

test('un video demasiado largo se rechaza con su motivo y no se sube', async () => {
  api.listExercises.mockResolvedValue([press])
  video.prepareVideo.mockResolvedValue({ ok: false, plan: { kind: 'reject', reason: 'too_long' } })
  render(<Exercises />)
  const card = (await screen.findByRole('heading', { name: 'Press de pecho' })).closest('article')!
  await userEvent.click(within(card).getByRole('button', { name: 'Editar' }))
  await userEvent.upload(screen.getByLabelText(/subir video/i), new File(['x'], 'largo.mov', { type: 'video/quicktime' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/largo/i)
  expect(api.setExerciseVideo).not.toHaveBeenCalled()
})

test('un video válido se prepara y se sube al ejercicio', async () => {
  api.listExercises.mockResolvedValue([press])
  const blob = new Blob(['v'], { type: 'video/mp4' })
  video.prepareVideo.mockResolvedValue({ ok: true, blob, compressed: true, seconds: 20, originalBytes: 19e6 })
  api.setExerciseVideo.mockResolvedValue(undefined)
  render(<Exercises />)
  const card = (await screen.findByRole('heading', { name: 'Press de pecho' })).closest('article')!
  await userEvent.click(within(card).getByRole('button', { name: 'Editar' }))
  await userEvent.upload(screen.getByLabelText(/subir video/i), new File(['x'], 'press.mov', { type: 'video/quicktime' }))
  expect(await screen.findByText(/video guardado/i)).toBeInTheDocument()
  expect(api.setExerciseVideo).toHaveBeenCalledWith('coach-1', 'e1', blob)
})

test('archivar pide confirmación y saca el ejercicio de la lista', async () => {
  api.listExercises.mockResolvedValue([press, plank])
  api.updateExercise.mockResolvedValue(undefined)
  render(<Exercises />)
  const card = (await screen.findByRole('heading', { name: 'Plancha' })).closest('article')!
  await userEvent.click(within(card).getByRole('button', { name: 'Editar' }))
  await userEvent.click(screen.getByRole('button', { name: 'Archivar' }))
  expect(api.updateExercise).not.toHaveBeenCalled()
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Archivar' }))
  expect(api.updateExercise).toHaveBeenCalledWith('e2', { archived: true })
  expect(screen.queryByRole('heading', { name: 'Plancha' })).toBeNull()
})
