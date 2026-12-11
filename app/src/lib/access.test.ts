import { cleanCode, homeFor, pendingMessage } from './access'
import type { Profile } from './types'

const base: Profile = {
  id: 'u1', full_name: 'Daniela', role: 'pending', team_id: null, coach_id: null,
  group_code: null, active: true, pending_reason: null,
}

describe('cleanCode', () => {
  test('quita espacios, pasa a mayúsculas y agrega guiones que falten', () => {
    expect(cleanCode('  g-ab2c-d3ef ')).toBe('G-AB2C-D3EF')
    expect(cleanCode('gab2cd3ef')).toBe('G-AB2C-D3EF')
    expect(cleanCode('e ab2c d3ef')).toBe('E-AB2C-D3EF')
  })

  test('deja tal cual lo que no tiene forma de código, para que el servidor lo rechace', () => {
    expect(cleanCode('hola')).toBe('HOLA')
    expect(cleanCode('')).toBe('')
  })
})

describe('homeFor', () => {
  test('cada rol tiene su pantalla de inicio', () => {
    expect(homeFor({ ...base, role: 'student', coach_id: 'c', group_code: 'A', team_id: 't' })).toBe('/hoy')
    expect(homeFor({ ...base, role: 'coach', team_id: 't' })).toBe('/semana')
    expect(homeFor({ ...base, role: 'head_coach', team_id: 't' })).toBe('/semana')
    expect(homeFor({ ...base, role: 'admin' })).toBe('/admin')
    expect(homeFor(base)).toBe('/unirme')
  })

  test('una cuenta desactivada no entra a ninguna pantalla de trabajo', () => {
    expect(homeFor({ ...base, role: 'coach', team_id: 't', active: false })).toBe('/sin-acceso')
  })
})

describe('pendingMessage', () => {
  test('explica por qué la persona volvió a quedar sin grupo', () => {
    expect(pendingMessage('removed')).toMatch(/tu coach te quitó/i)
    expect(pendingMessage('coach_inactive')).toMatch(/ya no está activo/i)
    expect(pendingMessage(null)).toBeNull()
  })
})
