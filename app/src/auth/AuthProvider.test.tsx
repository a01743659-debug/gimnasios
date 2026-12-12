import { act, render, screen, waitFor } from '@testing-library/react'
import { AuthProvider, useAuth } from './AuthProvider'

const sb = vi.hoisted(() => ({
  listener: null as null | ((event: string, s: unknown) => void),
  getSession: vi.fn(),
}))
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: sb.getSession,
      onAuthStateChange: (cb: (event: string, s: unknown) => void) => {
        sb.listener = cb
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
    },
  },
}))
vi.mock('../lib/api', () => ({ getProfile: vi.fn(), friendly: (e: unknown) => String(e) }))

function Probe() {
  const { loading, session } = useAuth()
  return <p>{loading ? 'cargando' : session ? 'con sesión' : 'sin sesión'}</p>
}

beforeEach(() => localStorage.clear())

test('si la sesión se cierra sola (token vencido, otra pestaña), se borra lo guardado en el celular', async () => {
  sb.getSession.mockResolvedValue({ data: { session: null } })
  localStorage.setItem('rutinas:hoy:u1', '{"x":1}')
  localStorage.setItem('otra-app', 'se queda')
  render(<AuthProvider><Probe /></AuthProvider>)
  await screen.findByText('sin sesión')
  act(() => sb.listener!('SIGNED_OUT', null))
  await waitFor(() => expect(localStorage.getItem('rutinas:hoy:u1')).toBeNull())
  expect(localStorage.getItem('otra-app')).toBe('se queda')
})

test('si no se puede leer la sesión guardada, la app no se queda cargando', async () => {
  sb.getSession.mockRejectedValue(new Error('almacenamiento bloqueado'))
  render(<AuthProvider><Probe /></AuthProvider>)
  expect(await screen.findByText('sin sesión')).toBeInTheDocument()
})
