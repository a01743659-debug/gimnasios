import { buildSteps, totalSeconds } from './timer'

test('3 ejercicios × 15 s × 3 vueltas sin descanso: preparar + 9 intervalos de trabajo', () => {
  const steps = buildSteps(['JJ', 'Desplante estático', 'Desplante corto'], { work: 15, rest: 0, rounds: 3 })
  expect(steps[0]).toEqual({ kind: 'prepare', name: 'JJ', seconds: 5, round: 1 })
  const work = steps.filter((s) => s.kind === 'work')
  expect(work.map((s) => s.name)).toEqual(['JJ', 'Desplante estático', 'Desplante corto', 'JJ', 'Desplante estático', 'Desplante corto', 'JJ', 'Desplante estático', 'Desplante corto'])
  expect(work.map((s) => s.round)).toEqual([1, 1, 1, 2, 2, 2, 3, 3, 3])
  expect(steps).toHaveLength(10)
  expect(totalSeconds(steps)).toBe(5 + 9 * 15)
})

test('con descanso: hay descanso entre intervalos pero no al final, y anuncia lo que sigue', () => {
  const steps = buildSteps(['A', 'B'], { work: 20, rest: 10, rounds: 2 })
  expect(steps.map((s) => s.kind)).toEqual(['prepare', 'work', 'rest', 'work', 'rest', 'work', 'rest', 'work'])
  expect(steps[2]).toEqual({ kind: 'rest', name: 'B', seconds: 10, round: 1 })
  expect(steps[4]).toEqual({ kind: 'rest', name: 'A', seconds: 10, round: 2 })
  expect(steps.at(-1)).toEqual({ kind: 'work', name: 'B', seconds: 20, round: 2 })
})

test('sin ejercicios no hay pasos', () => {
  expect(buildSteps([], { work: 15, rest: 0, rounds: 3 })).toEqual([])
})
