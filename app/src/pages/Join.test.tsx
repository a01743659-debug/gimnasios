import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import type { Profile } from '../lib/types'
import Join from './Join'

const api = vi.hoisted(() => ({ redeemCode: vi.fn(), getPersonName: vi.fn(), getProfile: vi.fn() }))
vi.mock('../lib/api', async (orig) => ({ ...(await orig<typeof import('../lib/api')>()), ...api }))

const auth = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
vi.mock('../auth/AuthProvider', () => ({ useAuth: () => auth.value }))

const pending: Profile = { id: 'u1', full_name: 'Daniela', role: 'pending', team_id: null, coach_id: null, group_code: null, active: true, pending_reason: null }

function setup(profile: Profile = pending) {
  const reload = vi.fn()
  auth.value = { profile, reload }
  render(<MemoryRouter><Join /></MemoryRouter>)
  return { reload }
}

beforeEach(() => vi.clearAllMocks())

test('limpia el código, lo canjea y muestra a qué coach y grupo se unió', async () => {
  api.redeemCode.mockResolvedValue({ ok: true, role: 'student', group: 'B' })
  api.getProfile.mockResolvedValue({ ...pending, role: 'student', coach_id: 'c1', group_code: 'B', team_id: 't' })
  api.getPersonName.mockResolvedValue('Ana')
  setup()

  expect(screen.getByText(/hola, daniela/i)).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText(/código/i), ' g ab2c d3ef ')
  await userEvent.click(screen.getByRole('button', { name: /unirme/i }))

  expect(api.redeemCode).toHaveBeenCalledWith('G-AB2C-D3EF')
  expect(await screen.findByText(/te uniste a ana/i)).toBeInTheDocument()
  expect(screen.getByText(/grupo b · gimnasio/i)).toBeInTheDocument()
})

test('muestra el motivo cuando el código no sirve y deja intentar otra vez', async () => {
  api.redeemCode.mockResolvedValue({ ok: false, error: 'Código inválido o vencido. Revisa que esté bien escrito o pide uno nuevo.' })
  setup()
  await userEvent.type(screen.getByLabelText(/código/i), 'G-XXXX-XXXX')
  await userEvent.click(screen.getByRole('button', { name: /unirme/i }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/inválido o vencido/i)
  expect(screen.getByRole('button', { name: /unirme/i })).toBeEnabled()
})

test('no manda nada si el campo está vacío', async () => {
  setup()
  await userEvent.click(screen.getByRole('button', { name: /unirme/i }))
  expect(api.redeemCode).not.toHaveBeenCalled()
  expect(screen.getByRole('alert')).toHaveTextContent(/escribe el código/i)
})

test('explica por qué la persona quedó sin grupo', () => {
  setup({ ...pending, pending_reason: 'removed' })
  expect(screen.getByText(/tu coach te quitó/i)).toBeInTheDocument()
})

test('avisa que el coach podrá ver sus pesos', () => {
  setup()
  expect(screen.getByText(/podrá ver tu historial/i)).toBeInTheDocument()
})
