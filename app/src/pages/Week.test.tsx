import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { DaySummary } from '../lib/api'
import Week from './Week'

const api = vi.hoisted(() => ({ listDays: vi.fn(), createDay: vi.fn(), copyDay: vi.fn(), copyWeek: vi.fn(), listRecentDays: vi.fn() }))
vi.mock('../lib/api', async (orig) => ({ ...(await orig<typeof import('../lib/api')>()), ...api }))

const monday: DaySummary = { id: 'd1', day: '2026-12-14', title: 'Inferior', blocks: [{ name: 'Calentamiento', count: 2 }, { name: 'Principal', count: 4 }] }

function open(url = '/semana?g=A&w=2026-12-14') {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/semana" element={<Week />} />
        <Route path="/semana/dia/:id" element={<p>Editor del día</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => { vi.clearAllMocks(); api.listDays.mockResolvedValue([monday]) })

test('muestra lunes a viernes; los días con rutina dicen sus bloques y los vacíos ofrecen crear', async () => {
  open()
  expect(await screen.findByRole('heading', { name: 'Semana del 14 al 18 de diciembre' })).toBeInTheDocument()
  expect(api.listDays).toHaveBeenCalledWith('A', '2026-12-14', '2026-12-18')
  const lunes = screen.getByRole('region', { name: /lunes/i })
  expect(within(lunes).getByText('Inferior')).toBeInTheDocument()
  expect(within(lunes).getByText('Principal · 4')).toBeInTheDocument()
  const viernes = screen.getByRole('region', { name: /viernes/i })
  expect(within(viernes).getByRole('button', { name: 'Crear rutina' })).toBeInTheDocument()
})

test('cambiar de grupo carga las rutinas de ese grupo', async () => {
  open()
  await screen.findByText('Inferior')
  await userEvent.click(screen.getByRole('tab', { name: /B · Gimnasio/ }))
  expect(api.listDays).toHaveBeenLastCalledWith('B', '2026-12-14', '2026-12-18')
})

test('las flechas cambian de semana', async () => {
  open()
  await screen.findByText('Inferior')
  await userEvent.click(screen.getByRole('button', { name: /semana siguiente/i }))
  expect(await screen.findByRole('heading', { name: /semana del 21 al 25 de diciembre/i })).toBeInTheDocument()
  expect(api.listDays).toHaveBeenLastCalledWith('A', '2026-12-21', '2026-12-25')
})

test('crear rutina en un día vacío abre su editor', async () => {
  api.createDay.mockResolvedValue('nuevo')
  open()
  const martes = await screen.findByRole('region', { name: /martes/i })
  await userEvent.click(within(martes).getByRole('button', { name: 'Crear rutina' }))
  expect(api.createDay).toHaveBeenCalledWith('A', '2026-12-15')
  expect(await screen.findByText('Editor del día')).toBeInTheDocument()
})

test('copiar de otro día pide el origen y copia a ese día y grupo', async () => {
  api.listRecentDays.mockResolvedValue([{ id: 'd1', day: '2026-12-14', title: 'Inferior', group_code: 'A' }])
  api.copyDay.mockResolvedValue('copia')
  open('/semana?g=B&w=2026-12-14')
  const miercoles = await screen.findByRole('region', { name: /miércoles/i })
  await userEvent.click(within(miercoles).getByRole('button', { name: 'Copiar de otro día' }))
  const dialog = await screen.findByRole('dialog')
  await userEvent.selectOptions(within(dialog).getByLabelText(/copiar de/i), 'd1')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Copiar' }))
  expect(api.copyDay).toHaveBeenCalledWith('d1', '2026-12-16', 'B')
})

test('copiar otra semana muestra el motivo si la semana ya tiene rutinas', async () => {
  api.copyWeek.mockRejectedValue(new Error('La semana destino ya tiene rutinas'))
  open()
  await screen.findByText('Inferior')
  await userEvent.click(screen.getByRole('button', { name: /copiar otra semana/i }))
  const dialog = await screen.findByRole('dialog')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Copiar semana' }))
  expect(api.copyWeek).toHaveBeenCalledWith('A', '2026-12-07', '2026-12-14', 'A')
  expect(await within(dialog).findByRole('alert')).toHaveTextContent(/ya tiene rutinas/i)
})

test('si crear un día falla (otra pestaña ya lo creó), lo avisa sin tapar la semana y la recarga', async () => {
  api.createDay.mockRejectedValue(new Error('Eso ya existe. Recarga la página para ver lo más reciente.'))
  open()
  const martes = await screen.findByRole('region', { name: /martes/i })
  api.listDays.mockResolvedValue([monday, { ...monday, id: 'd2', day: '2026-12-15', title: 'Superior' }])
  await userEvent.click(within(martes).getByRole('button', { name: 'Crear rutina' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Eso ya existe')
  expect(await screen.findByText('Superior')).toBeInTheDocument()
  expect(screen.queryByText('Algo salió mal')).toBeNull()
})

test('al cambiar rápido de grupo, una respuesta vieja no pisa la del grupo elegido', async () => {
  let releaseA!: (v: DaySummary[]) => void
  api.listDays.mockImplementationOnce(() => new Promise((r) => { releaseA = r }))
  api.listDays.mockResolvedValueOnce([{ ...monday, title: 'Rutina de B' }])
  open()
  await userEvent.click(screen.getByRole('tab', { name: /^B/ }))
  expect(await screen.findByText('Rutina de B')).toBeInTheDocument()
  releaseA([{ ...monday, title: 'Rutina de A' }])
  await new Promise((r) => setTimeout(r, 20))
  expect(screen.queryByText('Rutina de A')).toBeNull()
})
