// Prueba de punta a punta del alumno (en un iPhone simulado) contra el Supabase LOCAL y la app en modo dev.
// Uso: npm run e2e:alumno   (con supabase y `npm run dev -- --port 5180` arriba)
// Recorre: ve la rutina de hoy con "Última vez" → anota pesos por serie → marca todo y la sesión
// se completa → al recargar sigue igual → sin señal avisa y se guarda solo al volver → historial.
import { chromium, devices, service, ok, done, expect, call, team, PASS, SHOTS, APP } from './lib.mjs'
import { addDays } from '../src/lib/dates.ts'

async function dayWith(coach, date, title, items) {
  const { data: day, error } = await coach.client.from('routine_days').insert({ group_code: 'A', day: date, title }).select('id').single()
  if (error) throw error
  const { data: block } = await coach.client.from('routine_blocks').insert({ routine_day_id: day.id, name: 'Principal', position: 0 }).select('id').single()
  const ids = []
  for (const [i, it] of items.entries()) {
    const { data, error: e } = await coach.client.from('routine_items').insert({ block_id: block.id, position: i, ...it }).select('id').single()
    if (e) throw e
    ids.push(data.id)
  }
  return { id: day.id, items: ids }
}

const browser = await chromium.launch()
try {
  const { coach, student } = await team('alumno')
  const ex = {}
  for (const [name, measure] of [['Press de pecho', 'weight_reps'], ['Plancha', 'time']]) {
    const { data, error } = await coach.client.from('exercises').insert({ name, measure, notes: name === 'Plancha' ? 'Cuerpo en línea recta' : '' }).select('id').single()
    if (error) throw error
    ex[name] = data.id
  }
  const today = await call(coach, 'team_today', {})
  // Ayer: la alumna ya hizo press con 40 kg × 10 (es "la última vez").
  const ayer = await dayWith(coach, addDays(today, -1), 'Ayer', [{ exercise_id: ex['Press de pecho'], sets: 1, reps: '10' }])
  const { data: s0 } = await student.client.from('workout_sessions').insert({ routine_day_id: ayer.id }).select('id').single()
  await student.client.from('set_logs').insert({ session_id: s0.id, routine_item_id: ayer.items[0], set_number: 1, weight_kg: 40, reps: 10 })
  const hoy = await dayWith(coach, today, 'Pecho y core', [
    { exercise_id: ex['Press de pecho'], sets: 3, reps: '8', rest_sec: 90 },
    { exercise_id: ex['Plancha'], sets: 2, reps: '30 s', notes: 'Sin arquear la espalda' },
  ])
  ok('rutina de ayer (con 40 kg × 10) y de hoy listas')

  const ctx = await browser.newContext({ ...devices['iPhone 13'] })
  const page = await ctx.newPage()
  await page.goto(`${APP}/entrar`)
  await page.getByLabel('Correo').fill(student.email)
  await page.getByLabel('Contraseña').fill(PASS)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL('**/hoy')
  await page.getByRole('heading', { name: 'Pecho y core' }).waitFor()
  await page.getByText('Última vez: 40 kg × 10').waitFor()
  await page.screenshot({ path: `${SHOTS}/alumno-hoy.png` })
  ok('la alumna ve su rutina de hoy con "Última vez: 40 kg × 10"')

  await page.getByRole('button', { name: /Press de pecho.*3 series/ }).click()
  await page.getByRole('heading', { name: 'Press de pecho' }).waitFor()
  for (const [n, kg, reps] of [[1, '45', '8'], [2, '45', '8'], [3, '47,5', '6']]) {
    await page.getByLabel(`Peso (kg) serie ${n}`).fill(kg)
    await page.getByLabel(`Reps serie ${n}`).fill(reps)
  }
  await page.screenshot({ path: `${SHOTS}/alumno-ejercicio.png` })
  await page.getByRole('button', { name: 'Hecho · siguiente' }).click()
  await page.getByRole('heading', { name: 'Plancha' }).waitFor()
  await page.getByText('Nota del coach:').waitFor()
  await page.getByLabel('Segundos serie 1').fill('30')
  await page.getByLabel('Segundos serie 2').fill('35')
  await page.getByRole('button', { name: 'Hecho', exact: true }).click()
  await page.getByText('¡Sesión completada! Buen trabajo.').waitFor()
  await page.getByRole('status', { name: 'Estado de guardado' }).getByText('Guardado ✓').waitFor()
  ok('anotó 3 series de press y 2 de plancha; al marcar todo la sesión se completó')

  const { data: ses } = await service.from('workout_sessions').select('id, completed_at').eq('routine_day_id', hoy.id).single()
  const { data: logs } = await service.from('set_logs').select('routine_item_id, set_number, weight_kg, reps, duration_sec').eq('session_id', ses.id).order('routine_item_id').order('set_number')
  const press = logs.filter((l) => l.routine_item_id === hoy.items[0]).map((l) => `${Number(l.weight_kg)}x${l.reps}`)
  const plank = logs.filter((l) => l.routine_item_id === hoy.items[1]).map((l) => l.duration_sec)
  expect(ses.completed_at && press.join() === '45x8,45x8,47.5x6' && plank.join() === '30,35', `guardado en la base: ${press} / ${plank}`)
  ok('la base tiene la sesión completada con cada serie (45×8, 45×8, 47.5×6 · 30 s, 35 s)')

  await page.reload()
  await page.getByRole('heading', { name: 'Pecho y core' }).waitFor()
  expect(await page.getByRole('button', { name: 'Marcar Press de pecho' }).getAttribute('aria-pressed') === 'true', 'press sigue marcado')
  expect(await page.getByRole('button', { name: 'Marcar Plancha' }).getAttribute('aria-pressed') === 'true', 'plancha sigue marcada')
  await page.getByText('¡Sesión completada! Buen trabajo.').waitFor()
  ok('al recargar se conservan las marcas y la sesión completada')

  await ctx.setOffline(true)
  await page.getByRole('button', { name: 'Marcar Plancha' }).click()
  await page.getByRole('status', { name: 'Estado de guardado' }).getByText('Sin conexión').waitFor()
  await page.screenshot({ path: `${SHOTS}/alumno-sin-señal.png` })
  await ctx.setOffline(false)
  await page.getByRole('status', { name: 'Estado de guardado' }).getByText('Guardado ✓').waitFor({ timeout: 15000 })
  const { data: checks } = await service.from('item_checks').select('routine_item_id').eq('session_id', ses.id)
  expect(checks.length === 1 && checks[0].routine_item_id === hoy.items[0], 'al volver la señal se guardó el desmarcado')
  ok('sin señal avisa "Sin conexión" y al volver la señal se guarda solo')

  await page.getByRole('link', { name: 'Historial' }).click()
  const card = page.getByRole('link', { name: /Pecho y core/ })
  await card.waitFor()
  expect((await page.getByRole('link', { name: /Grupo A/ }).count()) === 2, 'el historial tiene las 2 sesiones')
  await card.click()
  await page.getByText('Serie 3: 47.5 kg × 6').waitFor()
  await page.getByText('Serie 2: 35 s').waitFor()
  await page.screenshot({ path: `${SHOTS}/alumno-historial.png`, fullPage: true })
  ok('el historial muestra las 2 sesiones y el detalle con cada serie')

  done()
} catch (e) {
  console.error(e)
  process.exitCode = 1
} finally {
  await browser.close()
}
