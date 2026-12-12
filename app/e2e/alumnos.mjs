// Prueba de punta a punta de la pantalla Alumnos del coach contra el Supabase LOCAL y la app en modo dev.
// Uso: npm run e2e:alumnos   (con supabase y `npm run dev -- --port 5180` arriba)
// Recorre: ✓ de quién entrenó hoy → historial y pesos del alumno (solo lectura) → cambiar de grupo
// cambia lo que ve el alumno → regenerar código rechaza el viejo → quitar y readmitir.
import { service, ok, done, expect, call, team, user, login, chromium, SHOTS, APP } from './lib.mjs'

async function dayWith(coach, group, date, title, exerciseId) {
  const { data: day, error } = await coach.client.from('routine_days').insert({ group_code: group, day: date, title }).select('id').single()
  if (error) throw error
  const { data: block } = await coach.client.from('routine_blocks').insert({ routine_day_id: day.id, name: 'Principal', position: 0 }).select('id').single()
  const { data: item } = await coach.client.from('routine_items').insert({ block_id: block.id, exercise_id: exerciseId, position: 0, sets: 3, reps: '10' }).select('id').single()
  return { id: day.id, item: item.id }
}

const browser = await chromium.launch()
try {
  const { coach, student, studentB } = await team('alumnos')
  const { data: ex } = await coach.client.from('exercises').insert({ name: 'Press de pecho', measure: 'weight_reps', notes: '' }).select('id').single()
  const today = await call(coach, 'team_today', {})
  const dayA = await dayWith(coach, 'A', today, 'Rutina A', ex.id)
  const dayB = await dayWith(coach, 'B', today, 'Rutina B', ex.id)
  // La alumna A completa su rutina con 40 kg × 10.
  const { data: s } = await student.client.from('workout_sessions').insert({ routine_day_id: dayA.id }).select('id').single()
  await student.client.from('set_logs').insert({ session_id: s.id, routine_item_id: dayA.item, set_number: 1, weight_kg: 40, reps: 10 })
  await student.client.from('item_checks').insert({ session_id: s.id, routine_item_id: dayA.item })
  await student.client.from('workout_sessions').update({ completed_at: new Date().toISOString() }).eq('id', s.id)
  ok('rutinas de hoy para A y B; la alumna A ya completó la suya')

  const page = await login(browser, coach)
  await page.getByRole('link', { name: 'Alumnos' }).click()
  await page.getByText('Hoy completaron su rutina 1 de 2').waitFor()
  await page.getByRole('listitem', { name: 'Alumna alumnos' }).getByText('Entrenó hoy ✓').waitFor()
  await page.getByRole('listitem', { name: 'Alumna B alumnos' }).getByText('Sin entrenar hoy').waitFor()
  await page.screenshot({ path: `${SHOTS}/coach-alumnos.png`, fullPage: true })
  ok('el coach ve el ✓ de quien completó hoy')

  await page.getByRole('listitem', { name: 'Alumna alumnos' }).getByRole('link', { name: 'Ver historial' }).click()
  await page.getByRole('heading', { name: 'Alumna alumnos' }).waitFor()
  await page.getByRole('link', { name: /Rutina A/ }).click()
  await page.getByText('Serie 1: 40 kg × 10').waitFor()
  expect(await page.getByRole('textbox').count() === 0, 'el detalle es solo lectura (sin campos para editar)')
  await page.screenshot({ path: `${SHOTS}/coach-historial-alumno.png`, fullPage: true })
  ok('el coach abre el historial de su alumna y ve sus pesos (solo lectura)')

  await page.goto(`${APP}/alumnos`)
  await page.getByRole('button', { name: 'Más opciones de Alumna B alumnos' }).click()
  await page.getByRole('dialog').getByLabel('Grupo').selectOption('A')
  await page.getByRole('dialog').getByRole('button', { name: 'Cambiar de grupo' }).click()
  await page.getByText('Alumna B alumnos ahora está en el grupo A · Clase.').waitFor()
  const { data: seen } = await studentB.client.from('routine_days').select('id').eq('day', today)
  expect(seen.length === 1 && seen[0].id === dayA.id && seen[0].id !== dayB.id, 'tras cambiar de grupo ve la rutina del grupo A')
  ok('cambiar de grupo cambia la rutina que ve la alumna')

  const { data: before } = await coach.client.from('group_codes').select('code').eq('group_code', 'C').single()
  const codes = page.getByRole('region', { name: 'Códigos de grupo' })
  await codes.getByRole('button', { name: 'Regenerar' }).nth(2).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Regenerar código' }).click()
  await page.getByText(/Nuevo código del grupo C: G-/).waitFor()
  const newCode = (await page.getByText(/Nuevo código del grupo C: G-/).textContent()).split(': ')[1]
  const nuevo = await user('nuevo-alumnos', 'Nuevo')
  const old = await nuevo.client.rpc('redeem_code', { p_code: before.code })
  expect(old.data?.ok === false, 'el código viejo se rechaza')
  await call(nuevo, 'redeem_code', { p_code: newCode.trim() })
  ok('tras regenerar, el código viejo se rechaza y el nuevo funciona')

  await page.reload()
  await page.getByRole('button', { name: 'Más opciones de Nuevo' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Quitar alumno' }).click()
  await page.getByRole('dialog', { name: '¿Quitar a Nuevo?' }).getByRole('button', { name: 'Quitar alumno' }).click()
  await page.getByText('Quitaste a Nuevo.').waitFor()
  const removed = page.getByRole('region', { name: 'Alumnos quitados' })
  await removed.getByText('Nuevo').waitFor()
  expect((await nuevo.client.rpc('redeem_code', { p_code: newCode.trim() })).data?.ok === false, 'quitado no puede volver')
  await removed.getByRole('button', { name: 'Readmitir' }).click()
  await page.getByText('Nuevo ya puede volver a unirse con el código de su grupo.').waitFor()
  await call(nuevo, 'redeem_code', { p_code: newCode.trim() })
  ok('quitar bloquea al alumno; readmitir le deja volver con el código')

  const { data: logs } = await service.from('set_logs').select('weight_kg').eq('session_id', s.id)
  expect(logs.length === 1 && Number(logs[0].weight_kg) === 40, 'los pesos de la alumna no cambiaron')
  done()
} catch (e) {
  console.error(e)
  process.exitCode = 1
} finally {
  await browser.close()
}
