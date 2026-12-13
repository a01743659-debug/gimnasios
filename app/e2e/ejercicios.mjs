// Prueba de punta a punta del banco de ejercicios contra el Supabase LOCAL y la app en modo dev.
// Uso: VIDEO_FILE=/ruta/a/un/video.mp4 npm run e2e:ejercicios   (con supabase y `npm run dev -- --port 5180` arriba)
// Recorre: el coach crea un ejercicio → sube un video (se comprime en el navegador) → lo reproduce →
// su alumna puede pedir el video y los de otro equipo no → el coach archiva el ejercicio.
import { chromium, PASS, service, ok, done, expect, user, call, team, SHOTS, APP } from './lib.mjs'

const VIDEO = process.env.VIDEO_FILE
if (!VIDEO) throw new Error('Falta VIDEO_FILE (un video de 10-30 s)')

const browser = await chromium.launch()
try {
  const mine = await team('uno')
  const other = await team('dos')
  ok('equipos de prueba listos')

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  await page.goto(`${APP}/entrar`)
  await page.getByLabel('Correo').fill(mine.coach.email)
  await page.getByLabel('Contraseña').fill(PASS)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL('**/semana')
  await page.getByRole('link', { name: 'Ejercicios' }).click()
  await page.getByRole('heading', { name: 'Sentadilla con barra' }).waitFor()
  ok('el coach nuevo ya trae el banco de ejercicios de inicio')

  await page.getByRole('button', { name: 'Nuevo ejercicio' }).click()
  await page.getByLabel('Nombre').fill('Sentadilla con pausa')
  await page.getByLabel('¿Cómo se mide?').selectOption('weight_reps')
  await page.getByLabel('Indicaciones (opcional)').fill('Espalda recta, baja hasta paralelo')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await page.getByRole('heading', { name: 'Sentadilla con pausa' }).waitFor()
  ok('creó "Sentadilla con pausa"')

  await page.getByText('Subir video', { exact: true }).waitFor()
  await page.getByLabel('Subir video').setInputFiles(VIDEO)
  await page.getByText(/Video guardado ✓/).waitFor({ timeout: 120000 })
  const savedText = await page.getByText(/Video guardado ✓/).textContent()
  ok(`subió el video: ${savedText.trim()}`)

  const { data: ex } = await service.from('exercises').select('id, video_path, video_bytes').eq('coach_id', mine.coach.id).eq('name', 'Sentadilla con pausa').single()
  expect(ex.video_path?.startsWith(`${mine.coach.id}/`) && ex.video_bytes > 0, 'el ejercicio guarda ruta y tamaño del video')
  await page.getByRole('button', { name: 'Ver video' }).click()
  const duration = await page.locator('video').evaluate((v) => new Promise((res, rej) => {
    if (v.readyState >= 1) return res(v.duration)
    v.addEventListener('loadedmetadata', () => res(v.duration)); v.addEventListener('error', () => rej(new Error('el video no carga')))
  }))
  expect(duration > 1, `el video se reproduce (duración ${duration})`)
  await page.getByText(/Videos: [1-9]\d* MB de 300 MB/).waitFor()
  await page.screenshot({ path: `${SHOTS}/06-coach-ejercicio-video.png` })
  ok(`el video se reproduce en la app (${duration.toFixed(1)} s) y el contador de espacio se actualizó`)

  const sMine = await mine.student.client.storage.from('exercise-videos').createSignedUrl(ex.video_path, 60)
  expect(!sMine.error, `la alumna de este coach puede pedir el video (${sMine.error?.message})`)
  const res = await fetch(sMine.data.signedUrl)
  expect(res.ok, 'el enlace de la alumna descarga el video')
  const sOther = await other.coach.client.storage.from('exercise-videos').createSignedUrl(ex.video_path, 60)
  const sOtherStudent = await other.student.client.storage.from('exercise-videos').createSignedUrl(ex.video_path, 60)
  expect(sOther.error && sOtherStudent.error, 'ni el coach ni la alumna de otro equipo pueden pedir el video')
  ok('la alumna de este coach ve el video; los de otro equipo no')

  await page.getByRole('button', { name: 'Archivar' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Archivar' }).click()
  await page.waitForFunction(() => ![...document.querySelectorAll('h3')].some((h) => h.textContent === 'Sentadilla con pausa'))
  ok('archivó el ejercicio y desapareció de la lista')

  done()
} catch (e) {
  console.error(e)
  process.exitCode = 1
} finally {
  await browser.close()
}
