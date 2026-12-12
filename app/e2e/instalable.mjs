// Prueba de la app instalable (plan D1) contra el Supabase LOCAL y la versión compilada.
// Uso: npm run build && npx vite preview --port 4180 --strictPort  (en otra terminal), luego
//      VIDEO_FILE=/ruta/video.mp4 APP_URL=http://localhost:4180 npm run e2e:instalable
// Recorre: Chrome la considera instalable → la alumna abre su rutina y ve un video →
// en modo avión la app abre, muestra la rutina guardada (solo lectura) y el video se reproduce →
// cerrar sesión sin señal sí cierra la sesión (celular compartido).
import { readFileSync } from 'node:fs'
import { chromium, devices, ok, done, expect, call, team, PASS, SHOTS, APP } from './lib.mjs'

const VIDEO = process.env.VIDEO_FILE
if (!VIDEO) throw new Error('Falta VIDEO_FILE (un video mp4 de menos de 20 MB)')

const browser = await chromium.launch()
try {
  const { coach, student } = await team('pwa')
  const { data: ex } = await coach.client.from('exercises').insert({ name: 'Sentadilla', measure: 'weight_reps', notes: '' }).select('id').single()
  const path = `${coach.id}/${ex.id}-1.mp4`
  const up = await coach.client.storage.from('exercise-videos').upload(path, readFileSync(VIDEO), { contentType: 'video/mp4' })
  if (up.error) throw up.error
  await call(coach, 'attach_exercise_video', { p_exercise: ex.id, p_path: path })
  const today = await call(coach, 'team_today', {})
  const { data: day } = await coach.client.from('routine_days').insert({ group_code: 'A', day: today, title: 'Piernas' }).select('id').single()
  const { data: block } = await coach.client.from('routine_blocks').insert({ routine_day_id: day.id, name: 'Principal', position: 0 }).select('id').single()
  await coach.client.from('routine_items').insert({ block_id: block.id, exercise_id: ex.id, position: 0, sets: 3, reps: '10' })
  ok('rutina de hoy con un ejercicio que tiene video')

  const ctx = await browser.newContext({ ...devices['Pixel 7'] })
  const page = await ctx.newPage()
  await page.goto(`${APP}/entrar`)
  const manifest = await (await page.request.get(`${APP}/manifest.webmanifest`)).json()
  expect(manifest.display === 'standalone' && manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'), 'manifiesto con ícono adaptable')
  await page.evaluate(() => navigator.serviceWorker.ready)
  const cdp = await ctx.newCDPSession(page)
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
  expect(installabilityErrors.length === 0, `Chrome la considera instalable (${JSON.stringify(installabilityErrors)})`)
  ok('Chrome la considera instalable (manifiesto, íconos y service worker)')

  await page.getByLabel('Correo').fill(student.email)
  await page.getByLabel('Contraseña').fill(PASS)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.getByRole('heading', { name: 'Piernas' }).waitFor()
  await page.getByRole('button', { name: /Sentadilla.*3 series/ }).click()
  await page.getByRole('button', { name: 'Ver video' }).click()
  await page.locator('video').waitFor()
  const cached = await page.evaluate(async () => (await (await caches.open('rutinas-videos-v1')).keys()).length)
  expect(cached === 1, 'el video quedó guardado en el celular')
  ok('la alumna ve el video y queda guardado en el celular')

  await ctx.setOffline(true)
  await page.goto(`${APP}/hoy`)
  await page.getByText(/Sin conexión: estás viendo la última versión guardada/).waitFor()
  await page.getByRole('heading', { name: 'Piernas' }).waitFor()
  await page.screenshot({ path: `${SHOTS}/sin-senal-hoy.png` })
  ok('en modo avión la app abre y muestra la rutina guardada (solo lectura)')

  await page.getByRole('button', { name: /Sentadilla.*3 series/ }).click()
  await page.getByRole('button', { name: 'Ver video' }).click()
  const duration = await page.locator('video').evaluate((v) => new Promise((res, rej) => {
    if (v.readyState >= 1) return res(v.duration)
    v.addEventListener('loadedmetadata', () => res(v.duration)); v.addEventListener('error', () => rej(new Error('el video no carga sin señal')))
  }))
  expect(duration > 1, `el video se reproduce sin señal (${duration} s)`)
  ok(`en modo avión el video guardado se reproduce (${duration.toFixed(1)} s)`)

  await ctx.setOffline(false)
  await page.getByRole('button', { name: 'Volver a la rutina' }).click()
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await page.getByRole('button', { name: 'Marcar Sentadilla' }).and(page.locator(':not([disabled])')).waitFor()
  ok('al volver la señal, "Reintentar" vuelve al modo normal')

  // Celular compartido: cerrar sesión SIN señal debe cerrar de verdad (no solo cambiar de pantalla).
  await ctx.setOffline(true)
  await page.getByRole('link', { name: /Perfil/ }).click()
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await page.waitForURL('**/entrar')
  const left = await page.evaluate(() => Object.keys(localStorage))
  expect(left.length === 0, `sin señal, cerrar sesión borra todo lo guardado (quedó: ${left.join(', ')})`)
  await ctx.setOffline(false)
  await page.goto(`${APP}/hoy`)
  await page.getByRole('heading', { name: 'Entrar' }).waitFor()
  await page.screenshot({ path: `${SHOTS}/instalable-4-cerrar-sin-senal.png` })
  ok('sin señal, "Cerrar sesión" cierra de verdad: al volver la señal pide entrar otra vez')
  done()
} catch (e) {
  console.error(e)
  process.exitCode = 1
} finally {
  await browser.close()
}
