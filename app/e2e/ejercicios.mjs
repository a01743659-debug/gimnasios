// Prueba de punta a punta del banco de ejercicios contra el Supabase LOCAL y la app en modo dev.
// Uso: VIDEO_FILE=/ruta/a/un/video.mp4 npm run e2e:ejercicios   (con supabase y `npm run dev -- --port 5180` arriba)
// Recorre: el coach crea un ejercicio → sube un video (se comprime en el navegador) → lo reproduce →
// su alumna puede pedir el video y los de otro equipo no → el coach archiva el ejercicio.
import { execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createClient } from '@supabase/supabase-js'
// Playwright viene preinstalado en la máquina (no en package.json): se carga con require.
const { chromium } = createRequire(import.meta.url)('playwright')

const APP = process.env.APP_URL ?? 'http://localhost:5180'
const VIDEO = process.env.VIDEO_FILE
if (!VIDEO) throw new Error('Falta VIDEO_FILE (un video de 10-30 s)')
const SHOTS = process.env.SHOTS_DIR ?? 'e2e/capturas'
mkdirSync(SHOTS, { recursive: true })
const status = JSON.parse(execSync('npx supabase status -o json', { cwd: '..', stdio: ['ignore', 'pipe', 'ignore'] }).toString())
const service = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const PASS = 'Prueba-123456'
const run = Date.now().toString(36)
let step = 0
const ok = (msg) => console.log(`✓ ${++step}. ${msg}`)
function expect(cond, msg) { if (!cond) throw new Error(`FALLÓ: ${msg}`) }

async function user(who, name) {
  const email = `${who}-${run}@prueba.local`
  const { data, error } = await service.auth.admin.createUser({ email, password: PASS, email_confirm: true, user_metadata: { full_name: name } })
  if (error) throw error
  const client = createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false } })
  const s = await client.auth.signInWithPassword({ email, password: PASS })
  if (s.error) throw s.error
  return { id: data.user.id, email, client }
}
async function call(u, fn, args) {
  const { data, error } = await u.client.rpc(fn, args)
  if (error || data?.ok === false) throw new Error(`${fn}: ${error?.message ?? data.error}`)
  return data
}

const browser = await chromium.launch()
try {
  // Equipo armado por la API: admin → head coach → coach con una alumna.
  async function team(label) {
    const admin = await user(`admin-${label}`, 'Admin')
    await service.from('profiles').update({ role: 'admin' }).eq('id', admin.id)
    const t = await call(admin, 'create_team', { p_name: `Equipo ${label} ${run}` })
    const head = await user(`head-${label}`, 'Head'); await call(head, 'redeem_code', { p_code: t.head_code })
    const coach = await user(`coach-${label}`, `Coach ${label}`)
    await call(coach, 'redeem_code', { p_code: await call(head, 'create_staff_invite', {}) })
    const { data: codes } = await coach.client.from('group_codes').select('group_code, code')
    const student = await user(`alumna-${label}`, `Alumna ${label}`)
    await call(student, 'redeem_code', { p_code: codes.find((c) => c.group_code === 'A').code })
    return { coach, student }
  }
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
  await page.getByText('Aún no tienes ejercicios').waitFor()
  ok('el coach abre su banco vacío')

  await page.getByRole('button', { name: 'Nuevo ejercicio' }).click()
  await page.getByLabel('Nombre').fill('Sentadilla goblet')
  await page.getByLabel('¿Cómo se mide?').selectOption('weight_reps')
  await page.getByLabel('Indicaciones (opcional)').fill('Espalda recta, baja hasta paralelo')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await page.getByRole('heading', { name: 'Sentadilla goblet' }).waitFor()
  ok('creó "Sentadilla goblet"')

  await page.getByLabel('Subir video').setInputFiles(VIDEO)
  await page.getByText(/Video guardado ✓/).waitFor({ timeout: 120000 })
  const savedText = await page.getByText(/Video guardado ✓/).textContent()
  ok(`subió el video: ${savedText.trim()}`)

  const { data: ex } = await service.from('exercises').select('id, video_path, video_bytes').eq('coach_id', mine.coach.id).single()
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
  await page.getByText('Aún no tienes ejercicios').waitFor()
  ok('archivó el ejercicio y desapareció de la lista')

  console.log(`\nTODO BIEN: ${step} pasos. Capturas en ${SHOTS}/`)
} catch (e) {
  console.error(e)
  process.exitCode = 1
} finally {
  await browser.close()
}
