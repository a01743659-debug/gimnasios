import { checkSetInput, formatLast, formatSet, parseAmount, prescription, targetReps, toSetValues } from './workout'

const s = (weight_kg: number | null, reps: number | null, set_number = 1) =>
  ({ routine_item_id: 'i', set_number, weight_kg, reps, duration_sec: null, distance_m: null })

test('lee números con coma o punto y rechaza lo que no es número', () => {
  expect(parseAmount('42,5')).toBe(42.5)
  expect(parseAmount(' 40 ')).toBe(40)
  expect(parseAmount('')).toBeNull()
  expect(parseAmount('abc')).toBeNull()
  expect(parseAmount('-3')).toBeNull()
})

test('cada forma de medir se escribe como la diría un coach', () => {
  expect(formatSet('weight_reps', s(40, 10))).toBe('40 kg × 10')
  expect(formatSet('weight_reps', s(null, 10))).toBe('10 reps')
  expect(formatSet('weight_reps', s(42.5, null))).toBe('42.5 kg')
  expect(formatSet('reps', s(null, 12))).toBe('12 reps')
  expect(formatSet('time', { ...s(null, null), duration_sec: 45 })).toBe('45 s')
  expect(formatSet('distance', { ...s(null, null), distance_m: 400 })).toBe('400 m')
})

test('"Última vez" junta series iguales y lista las distintas', () => {
  expect(formatLast('weight_reps', [s(40, 10)])).toBe('40 kg × 10')
  expect(formatLast('weight_reps', [s(40, 10), s(40, 10, 2), s(40, 10, 3)])).toBe('3 × 40 kg × 10')
  expect(formatLast('weight_reps', [s(40, 10), s(45, 8, 2)])).toBe('40 kg × 10, 45 kg × 8')
  expect(formatLast('weight_reps', [])).toBe('')
})

test('la indicación del coach muestra series, repeticiones y descanso', () => {
  expect(prescription({ sets: 3, reps: '10', rest_sec: 90 })).toBe('3 series × 10 · descanso 90 s')
  expect(prescription({ sets: 4, reps: '', rest_sec: null })).toBe('4 series')
  expect(prescription({ sets: null, reps: '45 s', rest_sec: null })).toBe('45 s')
})

test('lo escrito en una serie se guarda en la columna de su forma de medir', () => {
  expect(toSetValues('weight_reps', '40', '10')).toEqual({ weight_kg: 40, reps: 10, duration_sec: null, distance_m: null })
  expect(toSetValues('reps', '12', '')).toEqual({ weight_kg: null, reps: 12, duration_sec: null, distance_m: null })
  expect(toSetValues('time', '45', '')).toEqual({ weight_kg: null, reps: null, duration_sec: 45, distance_m: null })
  expect(toSetValues('distance', '400', '')).toEqual({ weight_kg: null, reps: null, duration_sec: null, distance_m: 400 })
  expect(toSetValues('weight_reps', '10.5', '8.7')).toEqual({ weight_kg: 10.5, reps: 9, duration_sec: null, distance_m: null })
})

test('avisa qué está mal en lo escrito, en vez de descartarlo en silencio', () => {
  expect(checkSetInput('weight_reps', '42,5', '8')).toBeNull()
  expect(checkSetInput('weight_reps', '', '')).toBeNull()
  expect(checkSetInput('weight_reps', '-5', '8')).toBe('Escribe el peso solo con números, por ejemplo 42,5.')
  expect(checkSetInput('weight_reps', 'abc', '')).toBe('Escribe el peso solo con números, por ejemplo 42,5.')
  expect(checkSetInput('weight_reps', '1.234,5', '')).toBe('Escribe el peso solo con números, por ejemplo 42,5.')
  expect(checkSetInput('weight_reps', '42,555', '')).toBe('El peso lleva máximo dos decimales.')
  expect(checkSetInput('weight_reps', '1500', '')).toBe('El peso máximo es 1000 kg.')
  expect(checkSetInput('weight_reps', '40', '1e3')).toBe('Escribe las repeticiones como número entero, por ejemplo 8.')
  expect(checkSetInput('weight_reps', '40', '8.5')).toBe('Escribe las repeticiones como número entero, por ejemplo 8.')
  expect(checkSetInput('weight_reps', '40', '1001')).toBe('Máximo 1000 repeticiones.')
  expect(checkSetInput('time', '7201', '')).toBe('Máximo 7200 segundos.')
  expect(checkSetInput('distance', '100001', '')).toBe('Máximo 100000 metros.')
  expect(checkSetInput('reps', '12', '')).toBeNull()
})

test('las reps del objetivo se prellenan solo si el coach puso un número', () => {
  expect(targetReps('8')).toBe('8')
  expect(targetReps(' 10 ')).toBe('10')
  expect(targetReps('8-10')).toBe('')
  expect(targetReps('al fallo')).toBe('')
  expect(targetReps('')).toBe('')
})
