import { addDays, dayLabel, mondayOf, weekDates, weekLabel } from './dates'

// Las fechas viajan como texto 'YYYY-MM-DD' (igual que la columna date de Postgres),
// así ninguna zona horaria puede mover el día.
describe('mondayOf', () => {
  test('cualquier día de la semana devuelve su lunes', () => {
    expect(mondayOf('2026-12-14')).toBe('2026-12-14') // lunes
    expect(mondayOf('2026-12-17')).toBe('2026-12-14') // jueves
    expect(mondayOf('2026-12-20')).toBe('2026-12-14') // domingo
  })
  test('cruza meses y años', () => {
    expect(mondayOf('2027-01-01')).toBe('2026-12-28')
  })
})

test('addDays suma y resta días a una fecha', () => {
  expect(addDays('2026-12-28', 7)).toBe('2027-01-04')
  expect(addDays('2026-03-02', -2)).toBe('2026-02-28')
})

test('weekDates da lunes a viernes', () => {
  expect(weekDates('2026-12-14')).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'])
})

test('weekLabel describe la semana en español', () => {
  expect(weekLabel('2026-12-14')).toBe('Semana del 14 al 18 de diciembre')
  expect(weekLabel('2026-12-28')).toBe('Semana del 28 de diciembre al 1 de enero')
})

test('dayLabel nombra el día', () => {
  expect(dayLabel('2026-12-14')).toBe('Lunes 14 de diciembre')
})
