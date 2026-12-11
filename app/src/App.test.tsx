import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from './App'
import type { Profile } from './lib/types'

const auth = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
vi.mock('./auth/AuthProvider', () => ({ useAuth: () => auth.value }))
vi.mock('./lib/api', async (orig) => ({
  ...(await orig<typeof import('./lib/api')>()),
  listTeams: vi.fn().mockResolvedValue([]),
  listStaff: vi.fn().mockResolvedValue([]),
  listOpenInvites: vi.fn().mockResolvedValue([]),
}))

const base: Profile = { id: 'u1', full_name: 'Ana', role: 'pending', team_id: null, coach_id: null, group_code: null, active: true, pending_reason: null }

function at(path: string, profile: Profile | null, extra: Record<string, unknown> = {}) {
  auth.value = { session: profile ? { user: { id: profile.id, email: 'a@b.c' } } : null, profile, loading: false, error: null, recovering: false, reload: vi.fn(), ...extra }
  render(<MemoryRouter initialEntries={[path]}><AppRoutes /></MemoryRouter>)
}

test('sin sesión, cualquier pantalla privada manda a Entrar', () => {
  at('/semana', null)
  expect(screen.getByRole('heading', { name: 'Entrar' })).toBeInTheDocument()
})

test('una cuenta sin grupo siempre cae en "Únete a tu coach"', () => {
  at('/hoy', base)
  expect(screen.getByRole('heading', { name: /únete a tu coach/i })).toBeInTheDocument()
})

test('un alumno no puede abrir la administración ni el planeador', () => {
  const student = { ...base, role: 'student' as const, coach_id: 'c', group_code: 'A' as const, team_id: 't' }
  at('/admin', student)
  expect(screen.queryByRole('heading', { name: /administración/i })).toBeNull()
  expect(screen.getByRole('navigation', { name: 'Principal' })).toHaveTextContent('Historial')
})

test('un coach sin acceso ve el aviso de acceso pausado', () => {
  at('/semana', { ...base, role: 'coach', team_id: 't', active: false })
  expect(screen.getByRole('heading', { name: /acceso está pausado/i })).toBeInTheDocument()
})

test('solo el head coach ve "Equipo" en su menú; un coach no entra ahí', () => {
  at('/equipo', { ...base, role: 'coach', team_id: 't' })
  expect(screen.getByRole('navigation', { name: 'Principal' })).not.toHaveTextContent('Equipo')
  expect(screen.queryByRole('heading', { name: /dar acceso a un coach/i })).toBeNull()
})

test('el head coach sí abre Equipo', async () => {
  at('/equipo', { ...base, role: 'head_coach', team_id: 't' })
  expect(await screen.findByRole('heading', { name: /dar acceso a un coach/i })).toBeInTheDocument()
})

test('el admin entra directo a Administración', async () => {
  at('/', { ...base, role: 'admin' })
  expect(await screen.findByRole('heading', { name: /administración/i })).toBeInTheDocument()
})

test('quien llega del enlace de recuperar contraseña ve el formulario de contraseña nueva', () => {
  at('/', { ...base, role: 'student', coach_id: 'c', group_code: 'A', team_id: 't' }, { recovering: true })
  expect(screen.getByRole('heading', { name: /nueva contraseña/i })).toBeInTheDocument()
})
