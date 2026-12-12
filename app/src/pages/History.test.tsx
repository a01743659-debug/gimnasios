import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import History from './History'

const api = vi.hoisted(() => ({ listSessions: vi.fn(), getSessionDetail: vi.fn() }))
vi.mock('../lib/api', async (orig) => ({ ...(await orig<typeof import('../lib/api')>()), ...api }))
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'alumna-1' } }) }))

const item = (id: string, name: string, archived = false) => ({
  id, block_id: 'b1', exercise_id: `x-${id}`, position: 0, sets: 3, reps: '10', rest_sec: null, notes: '', archived,
  exercise: { name, measure: 'weight_reps' as const, video_path: null, notes: '' },
})

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/historial" element={<History />} />
        <Route path="/historial/:id" element={<History />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => vi.clearAllMocks())

test('lista las sesiones del alumno con su estado y lleva al detalle', async () => {
  api.listSessions.mockResolvedValue([
    { id: 's2', started_at: '', completed_at: '2026-12-15T15:00:00Z', day: '2026-12-15', title: 'Superior', group_code: 'A', checked: 4, sets: 9 },
    { id: 's1', started_at: '', completed_at: null, day: '2026-12-14', title: 'Inferior', group_code: 'A', checked: 1, sets: 1 },
  ])
  api.getSessionDetail.mockResolvedValue(null)
  open('/historial')
  const first = await screen.findByRole('link', { name: /Martes 15 de diciembre/ })
  expect(first).toHaveTextContent('Completada')
  expect(first).toHaveTextContent('4 ejercicios hechos · 9 series anotadas')
  expect(screen.getByRole('link', { name: /Lunes 14 de diciembre/ })).toHaveTextContent('Sin terminar')
  expect(api.listSessions).toHaveBeenCalledWith('alumna-1')
  await userEvent.click(first)
  expect(api.getSessionDetail).toHaveBeenCalledWith('s2')
})

test('sin sesiones lo explica', async () => {
  api.listSessions.mockResolvedValue([])
  open('/historial')
  expect(await screen.findByText('Aún no tienes sesiones')).toBeInTheDocument()
})

test('el detalle muestra cada serie anotada, incluso de un ejercicio que el coach ya quitó', async () => {
  api.getSessionDetail.mockResolvedValue({
    session: {
      id: 's1', student_id: 'alumna-1', completed_at: null, checked: ['i1'],
      sets: [
        { routine_item_id: 'i1', set_number: 2, weight_kg: 42.5, reps: 8, duration_sec: null, distance_m: null },
        { routine_item_id: 'i1', set_number: 1, weight_kg: 40, reps: 10, duration_sec: null, distance_m: null },
        { routine_item_id: 'i2', set_number: 1, weight_kg: 20, reps: 12, duration_sec: null, distance_m: null },
      ],
    },
    day: { id: 'd1', coach_id: 'c', group_code: 'A', day: '2026-12-14', title: 'Inferior', notes: '',
      blocks: [{ id: 'b1', name: 'Principal', position: 0, items: [item('i1', 'Press de pecho'), item('i2', 'Remo', true)] }] },
  })
  open('/historial/s1')
  const principal = await screen.findByRole('region', { name: 'Principal' })
  const lines = within(principal).getAllByRole('listitem').map((li) => li.textContent)
  expect(lines).toEqual(['Serie 1: 40 kg × 10', 'Serie 2: 42.5 kg × 8', 'Serie 1: 20 kg × 12'])
  expect(within(principal).getByText('Hecho ✓')).toBeInTheDocument()
  expect(within(principal).getByText('No marcado')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '‹ Historial' })).toHaveAttribute('href', '/historial')
})
