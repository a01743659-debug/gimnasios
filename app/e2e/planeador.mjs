// Prueba de punta a punta del planeador semanal contra el Supabase LOCAL y la app en modo dev.
// Uso: npm run e2e:planeador   (con supabase y `npm run dev -- --port 5180` arriba)
// Recorre: el coach arma el lunes de la semana pasada desde el banco → copia el día al martes →
// copia la semana entera a la siguiente (y una segunda vez se niega) → la alumna del grupo ve el día
// y la de otro grupo no → un ejercicio con pesos anotados se archiva en vez de borrarse.
import { chromium, service, ok, done, expect, call, team, login, SHOTS, APP } from './lib.mjs'
import { addDays, mondayOf, localToday, weekdayName, shortDate } from '../src/lib/dates.ts'

const browser = await chromium.launch()
try {
  const { coach, student, studentB } = await team('plan')
  for (const [name, notes] of [['Sentadilla', 'Espalda recta'], ['Press de pecho', '']]) {
    const { error } = await coach.client.from('exercises').insert({ name, measure: 'weight_reps', notes })
    if (error) throw error
  }
  ok('equipo y banco de ejercicios listos')

  // Semana pasada: todos sus días ya "llegaron", así la alumna puede anotar pesos.
  const today = await call(coach, 'team_today', {}) ?? localToday()
  const W = addDays(mondayOf(today), -7)
  const mon = W, tue = addDays(W, 1)
  const sec = (d) => `${weekdayName(d)} ${shortDate(d)}`

  const page = await login(browser, coach)
  await page.goto(`${APP}/semana?g=A&w=${W}`)
  await page.getByRole('region', { name: sec(mon) }).getByRole('button', { name: 'Crear rutina' }).click()
  await page.waitForURL('**/semana/dia/*')
  await page.getByRole('region', { name: 'Principal' }).waitFor()
  await page.getByLabel('Título del día').fill('Inferior')
  await page.getByLabel('Título del día').press('Tab')
  await page.getByText('Cambios guardados ✓').waitFor()
  ok('creó la rutina del lunes y le puso título')

  await page.getByLabel('Añadir a', { exact: true }).selectOption({ label: 'Principal' })
  await page.getByRole('button', { name: 'Añadir Sentadilla', exact: true }).click()
  await page.getByRole('region', { name: 'Principal' }).getByText('Sentadilla').waitFor()
  await page.getByRole('button', { name: 'Añadir Press de pecho', exact: true }).click()
  await page.getByLabel('Series de Press de pecho').waitFor()
  await page.getByLabel('Series de Press de pecho').fill('4')
  await page.getByLabel('Series de Press de pecho').press('Tab')
  await page.getByText('Cambios guardados ✓').waitFor()
  await page.getByRole('button', { name: 'Subir Press de pecho' }).click()
  await page.getByText('Cambios guardados ✓').waitFor()
  await page.screenshot({ path: `${SHOTS}/planeador-editor.png`, fullPage: true })

  const { data: dayRow } = await service.from('routine_days').select('id, title').eq('coach_id', coach.id).eq('day', mon).single()
  const { data: items } = await service.from('routine_items')
    .select('id, sets, position, exercises(name), routine_blocks!inner(name, routine_day_id)')
    .eq('routine_blocks.routine_day_id', dayRow.id).order('position')
  expect(dayRow.title === 'Inferior', 'el título se guardó')
  expect(items.length === 2 && items[0].exercises.name === 'Press de pecho' && items[0].sets === 4 && items[1].sets === 3,
    `ejercicios, series y orden guardados (${JSON.stringify(items.map((i) => [i.exercises.name, i.sets]))})`)
  ok('añadió 2 ejercicios, cambió series y reordenó; todo quedó guardado')

  await page.getByRole('button', { name: 'Listo' }).click()
  await page.waitForURL('**/semana?*')
  const monCard = page.getByRole('region', { name: sec(mon) })
  await monCard.getByText('Principal · 2').waitFor()
  ok('la semana muestra el resumen del lunes')

  await page.getByRole('region', { name: sec(tue) }).getByRole('button', { name: 'Copiar de otro día' }).click()
  await page.getByLabel('Copiar de').selectOption({ index: 1 })
  await page.getByRole('dialog').getByRole('button', { name: 'Copiar', exact: true }).click()
  await page.waitForURL('**/semana/dia/*')
  await page.getByRole('region', { name: 'Principal' }).getByText('Sentadilla').waitFor()
  await page.goBack()
  await page.getByRole('region', { name: sec(tue) }).getByText('Inferior').waitFor()
  ok('copió el lunes al martes')

  await page.getByRole('button', { name: 'Semana siguiente' }).click()
  await page.getByRole('region', { name: sec(addDays(mon, 7)) }).getByText('Sin rutina todavía.').waitFor()
  await page.getByRole('button', { name: 'Copiar otra semana…' }).click()
  await page.getByRole('button', { name: 'Copiar semana' }).click()
  await page.getByText('Listo: se copiaron 2 días.').waitFor()
  await page.getByRole('button', { name: 'Ver la semana' }).click()
  await page.getByRole('region', { name: sec(addDays(tue, 7)) }).getByText('Principal · 2').waitFor()
  await page.screenshot({ path: `${SHOTS}/planeador-semana.png`, fullPage: true })
  ok('copió la semana entera a la siguiente')

  await page.getByRole('button', { name: 'Copiar otra semana…' }).click()
  await page.getByRole('button', { name: 'Copiar semana' }).click()
  await page.getByRole('dialog').getByText(/ya tiene rutinas/).waitFor()
  await page.keyboard.press('Escape')
  ok('una segunda copia sobre la misma semana se niega ("ya tiene rutinas")')

  const seesA = await student.client.from('routine_days').select('id').eq('id', dayRow.id)
  const seesB = await studentB.client.from('routine_days').select('id').eq('id', dayRow.id)
  expect(seesA.data?.length === 1 && seesB.data?.length === 0, 'solo el grupo A ve el día del grupo A')
  ok('la alumna del grupo A ve el lunes; la del grupo B no')

  const pressId = items[0].id
  const { data: session, error: e1 } = await student.client.from('workout_sessions').insert({ routine_day_id: dayRow.id }).select('id').single()
  if (e1) throw e1
  const { error: e2 } = await student.client.from('set_logs').insert({ session_id: session.id, routine_item_id: pressId, set_number: 1, weight_kg: 40, reps: 8 })
  if (e2) throw e2
  await page.goto(`${APP}/semana/dia/${dayRow.id}`)
  await page.getByRole('button', { name: 'Quitar Press de pecho' }).click()
  await page.getByText('Cambios guardados ✓').waitFor()
  await expectGone(page, 'Series de Press de pecho')
  const { data: kept } = await service.from('routine_items').select('archived').eq('id', pressId).single()
  const { data: logs } = await service.from('set_logs').select('weight_kg').eq('routine_item_id', pressId)
  expect(kept?.archived === true && logs.length === 1, 'el ejercicio con pesos queda archivado y los pesos se conservan')
  ok('quitar un ejercicio que ya tiene pesos lo archiva y conserva los pesos')

  done()
} catch (e) {
  console.error(e)
  process.exitCode = 1
} finally {
  await browser.close()
}

async function expectGone(page, label) {
  await page.getByLabel(label).waitFor({ state: 'detached' })
}
