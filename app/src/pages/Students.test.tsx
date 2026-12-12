import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Students from './Students'

const api = vi.hoisted(() => ({
  teamToday: vi.fn(), listMyStudents: vi.fn(), sessionsOn: vi.fn(), listRemovedStudents: vi.fn(), getMyGroupCodes: vi.fn(),
  rotateGroupCode: vi.fn(), setStudentGroup: vi.fn(), removeStudent: vi.fn(), readmitStudent: vi.fn(),
  getPersonName: vi.fn(), listSessions: vi.fn(), getSessionDetail: vi.fn(),
}))
vi.mock('../lib/api', async (orig) => ({ ...(await orig<typeof import('../lib/api')>()), ...api }))
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'coach-1' } }) }))

function open(path = '/alumnos') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/alumnos" element={<Students />} />
        <Route path="/alumnos/:id" element={<Students />} />
        <Route path="/alumnos/:id/sesion/:sessionId" element={<Students />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  api.teamToday.mockResolvedValue('2026-12-14')
  api.listMyStudents.mockResolvedValue([
    { id: 'a1', full_name: 'Ana', group_code: 'A' },
    { id: 'a2', full_name: 'Beto', group_code: 'A' },
    { id: 'b1', full_name: 'Carla', group_code: 'B' },
  ])
  api.sessionsOn.mockResolvedValue([{ student_id: 'a1', completed_at: '2026-12-14T15:00:00Z' }, { student_id: 'b1', completed_at: null }])
  api.listRemovedStudents.mockResolvedValue([])
  api.getMyGroupCodes.mockResolvedValue({ A: 'G-AAAA-AAAA', B: 'G-BBBB-BBBB', C: 'G-CCCC-CCCC' })
  for (const f of [api.setStudentGroup, api.removeStudent, api.readmitStudent]) f.mockResolvedValue(undefined)
})

test('muestra quién entrenó hoy, agrupado por grupo', async () => {
  open()
  expect(await screen.findByText('Hoy completaron su rutina 1 de 3')).toBeInTheDocument()
  expect(api.sessionsOn).toHaveBeenCalledWith('2026-12-14')
  const a = screen.getByRole('region', { name: 'Grupo A · Clase' })
  expect(within(within(a).getByRole('listitem', { name: 'Ana' })).getByText('Entrenó hoy ✓')).toBeInTheDocument()
  expect(within(within(a).getByRole('listitem', { name: 'Beto' })).getByText('Sin entrenar hoy')).toBeInTheDocument()
  const b = screen.getByRole('region', { name: 'Grupo B · Gimnasio' })
  expect(within(b).getByText('Empezó hoy')).toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Grupo C · En casa' })).not.toBeInTheDocument()
  expect(within(a).getAllByRole('link', { name: 'Ver historial' })[0]).toHaveAttribute('href', '/alumnos/a1')
})

test('regenerar un código pide confirmación y muestra el nuevo', async () => {
  api.rotateGroupCode.mockResolvedValue('G-NUEV-OOOO')
  open()
  const codes = await screen.findByRole('region', { name: 'Códigos de grupo' })
  expect(within(codes).getByText('G-AAAA-AAAA')).toBeInTheDocument()
  await userEvent.click(within(codes).getAllByRole('button', { name: 'Regenerar' })[1])
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Regenerar código' }))
  expect(api.rotateGroupCode).toHaveBeenCalledWith('B')
  expect(await screen.findByText('Nuevo código del grupo B: G-NUEV-OOOO')).toBeInTheDocument()
})

test('cambiar a un alumno de grupo', async () => {
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Más opciones de Beto' }))
  const dialog = screen.getByRole('dialog')
  expect(within(dialog).getByRole('button', { name: 'Cambiar de grupo' })).toBeDisabled()
  await userEvent.selectOptions(within(dialog).getByLabelText('Grupo'), 'C')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Cambiar de grupo' }))
  expect(api.setStudentGroup).toHaveBeenCalledWith('a2', 'C')
  expect(await screen.findByText('Beto ahora está en el grupo C · En casa.')).toBeInTheDocument()
})

test('quitar a un alumno pide confirmación roja', async () => {
  open()
  await userEvent.click(await screen.findByRole('button', { name: 'Más opciones de Carla' }))
  await userEvent.click(screen.getByRole('button', { name: 'Quitar alumno' }))
  const confirm = screen.getByRole('dialog', { name: '¿Quitar a Carla?' })
  expect(api.removeStudent).not.toHaveBeenCalled()
  await userEvent.click(within(confirm).getByRole('button', { name: 'Quitar alumno' }))
  await waitFor(() => expect(api.removeStudent).toHaveBeenCalledWith('b1'))
  expect(await screen.findByText('Quitaste a Carla.')).toBeInTheDocument()
})

test('readmitir a un alumno quitado', async () => {
  api.listRemovedStudents.mockResolvedValue([{ student_id: 'x9', student_name: 'Diego', created_at: '' }])
  open()
  const removed = await screen.findByRole('region', { name: 'Alumnos quitados' })
  await userEvent.click(within(removed).getByRole('button', { name: 'Readmitir' }))
  expect(api.readmitStudent).toHaveBeenCalledWith('x9')
  expect(await screen.findByText('Diego ya puede volver a unirse con el código de su grupo.')).toBeInTheDocument()
})

test('el historial de un alumno lista sus sesiones con enlace al detalle', async () => {
  api.getPersonName.mockResolvedValue('Ana')
  api.listSessions.mockResolvedValue([
    { id: 's1', started_at: '', completed_at: null, day: '2026-12-14', title: 'Inferior', group_code: 'A', checked: 1, sets: 3 },
  ])
  open('/alumnos/a1')
  expect(await screen.findByRole('heading', { name: 'Ana' })).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: /Lunes 14 de diciembre/ })).toHaveAttribute('href', '/alumnos/a1/sesion/s1')
  expect(api.listSessions).toHaveBeenCalledWith('a1')
})

test('sin alumnos explica cómo invitarlos', async () => {
  api.listMyStudents.mockResolvedValue([])
  api.sessionsOn.mockResolvedValue([])
  open()
  expect(await screen.findByText('Aún no tienes alumnos')).toBeInTheDocument()
})
