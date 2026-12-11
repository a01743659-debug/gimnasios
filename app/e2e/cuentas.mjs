// Prueba de punta a punta de cuentas y accesos contra el Supabase LOCAL y la app en modo dev.
// Uso: con `npx supabase start` arriba y `npm run dev -- --port 5180` corriendo:  npm run e2e:cuentas
// Recorre: admin crea equipo → head coach se registra y canjea → da código a un coach → el coach
// se registra → un alumno se une con código de grupo → el head coach quita al coach → el alumno
// queda sin grupo con el mensaje correcto → el alumno borra su cuenta.
import { execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { createRequire } from 'node:module'
// Playwright viene preinstalado en la máquina (no en package.json): se carga con require.
const { chromium, devices } = createRequire(import.meta.url)('playwright')

const APP = process.env.APP_URL ?? 'http://localhost:5180'
const SHOTS = process.env.SHOTS_DIR ?? 'e2e/capturas'
mkdirSync(SHOTS, { recursive: true })
const status = JSON.parse(execSync('npx supabase status -o json', { cwd: '..', stdio: ['ignore', 'pipe', 'ignore'] }).toString())
const service = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } })

const run = Date.now().toString(36)
const PASS = 'Prueba-123456'
const mail = (who) => `${who}-${run}@prueba.local`
let step = 0
const ok = (msg) => console.log(`✓ ${++step}. ${msg}`)
function expect(cond, msg) { if (!cond) throw new Error(`FALLÓ: ${msg}`) }

async function signup(page, name, who) {
  await page.goto(`${APP}/crear-cuenta`)
  await page.getByLabel('Nombre y apellido').fill(name)
  await page.getByLabel('Correo').fill(mail(who))
  await page.getByLabel('Contraseña').fill(PASS)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Crear cuenta' }).click()
  await page.getByRole('heading', { name: 'Únete a tu coach' }).waitFor()
}

async function join(page, code) {
  await page.getByLabel('Código').fill(code)
  await page.getByRole('button', { name: 'Unirme' }).click()
  await page.getByRole('heading', { name: '¡Listo!' }).waitFor()
}

const browser = await chromium.launch()
try {
  // 0. Primer admin: igual que el SQL documentado (crear usuario + poner role = 'admin').
  const { data: created, error } = await service.auth.admin.createUser({ email: mail('admin'), password: PASS, email_confirm: true, user_metadata: { full_name: 'Admin' } })
  if (error) throw error
  await service.from('profiles').update({ role: 'admin' }).eq('id', created.user.id)

  // 1. Admin crea el equipo y obtiene el código de head coach.
  const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 })
  const admin = await adminCtx.newPage()
  await admin.goto(`${APP}/entrar`)
  await admin.getByLabel('Correo').fill(mail('admin'))
  await admin.getByLabel('Contraseña').fill(PASS)
  await admin.getByRole('button', { name: 'Entrar' }).click()
  await admin.getByRole('heading', { name: 'Administración' }).waitFor()
  await admin.getByLabel('Nombre del equipo').fill(`Equipo Norte ${run}`)
  await admin.getByRole('button', { name: 'Crear equipo' }).click()
  const headCode = (await admin.getByLabel('Código de head coach').textContent()).trim()
  expect(/^E-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(headCode), `código de head coach con formato (${headCode})`)
  await admin.screenshot({ path: `${SHOTS}/01-admin-equipo-creado.png` })
  ok(`admin creó el equipo y recibió ${headCode}`)

  // 2. El head coach se registra y canjea su código.
  const headCtx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 })
  const head = await headCtx.newPage()
  await signup(head, 'Laura Head', 'head')
  await join(head, headCode)
  await head.getByRole('button', { name: 'Ir a mi semana' }).click()
  await head.waitForURL('**/semana')
  ok('head coach se registró, canjeó y llegó a Semana')

  // 3. Un código ya usado no sirve otra vez.
  const intruderCtx = await browser.newContext(devices['iPhone 13'])
  const intruder = await intruderCtx.newPage()
  await signup(intruder, 'Intruso', 'intruso')
  await intruder.getByLabel('Código').fill(headCode)
  await intruder.getByRole('button', { name: 'Unirme' }).click()
  await intruder.getByRole('alert').filter({ hasText: /inválido o vencido/i }).waitFor()
  ok('el código de head coach ya usado se rechaza para otra persona')

  // 4. El head coach genera un código de coach.
  await head.getByRole('link', { name: 'Equipo' }).click()
  await head.getByRole('button', { name: 'Nuevo código de coach' }).click()
  const coachCode = (await head.getByLabel('Código de coach').textContent()).trim()
  await head.screenshot({ path: `${SHOTS}/02-head-coach-equipo.png` })
  ok(`head coach generó el código de coach ${coachCode}`)

  // 5. El coach se registra y canjea.
  const coachCtx = await browser.newContext({ viewport: { width: 1280, height: 860 } })
  const coach = await coachCtx.newPage()
  await signup(coach, 'Ana Coach', 'coach')
  await join(coach, coachCode)
  await coach.getByRole('button', { name: 'Ir a mi semana' }).click()
  await coach.waitForURL('**/semana')
  expect(!(await coach.getByRole('link', { name: 'Equipo' }).isVisible()), 'un coach normal no ve "Equipo"')
  ok('coach se registró, canjeó y no ve la sección Equipo')

  // 6. La alumna se une con el código de grupo B, escrito en minúsculas y con espacios.
  const coachId = (await service.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === mail('coach')).id
  const { data: gc, error: gcError } = await service.from('group_codes').select('code').eq('coach_id', coachId).eq('group_code', 'B').single()
  if (gcError) throw gcError
  const studentCtx = await browser.newContext(devices['iPhone 13'])
  const student = await studentCtx.newPage()
  await signup(student, 'Daniela Alumna', 'alumna')
  await student.screenshot({ path: `${SHOTS}/03-alumna-unirse.png` })
  await join(student, `  ${gc.code.toLowerCase().replaceAll('-', ' ')} `)
  await student.getByText('Te uniste a Ana Coach').waitFor()
  await student.getByText('Grupo B · Gimnasio').waitFor()
  await student.screenshot({ path: `${SHOTS}/04-alumna-unida.png` })
  await student.getByRole('button', { name: 'Ver mi rutina' }).click()
  await student.waitForURL('**/hoy')
  await student.getByRole('navigation', { name: 'Principal' }).getByText('Historial').waitFor()
  ok('alumna se unió con código en minúsculas y ve su grupo y su barra de navegación')

  // 7. La alumna no puede abrir pantallas de coach.
  await student.goto(`${APP}/semana`)
  await student.waitForURL('**/hoy')
  ok('la alumna que abre /semana termina en /hoy')

  // 8. El head coach quita el acceso al coach; la alumna queda sin grupo con el motivo.
  await head.reload()
  await head.getByRole('button', { name: 'Quitar acceso' }).first().click()
  await head.getByRole('dialog').getByRole('button', { name: 'Quitar acceso' }).click()
  await head.getByText('Sin acceso').waitFor()
  await student.goto(`${APP}/`)
  await student.getByRole('heading', { name: 'Únete a tu coach' }).waitFor()
  await student.getByText(/ya no está activo/i).waitFor()
  await coach.goto(`${APP}/`)
  await coach.getByRole('heading', { name: /acceso está pausado/i }).waitFor()
  await student.screenshot({ path: `${SHOTS}/05-alumna-coach-inactivo.png` })
  ok('al quitar al coach: el coach ve "acceso pausado" y la alumna vuelve a "Únete" con el motivo')

  // 9. La alumna borra su cuenta.
  await student.goto(`${APP}/perfil`)
  await student.getByRole('button', { name: 'Borrar mi cuenta' }).click()
  await student.getByRole('dialog').getByRole('button', { name: 'Borrar para siempre' }).click()
  await student.waitForURL('**/entrar')
  const { data: users } = await service.auth.admin.listUsers({ perPage: 1000 })
  expect(!users.users.some((u) => u.email === mail('alumna')), 'la cuenta de la alumna ya no existe')
  ok('la alumna borró su cuenta y ya no existe en Auth')

  console.log(`\nTODO BIEN: ${step} pasos. Capturas en ${SHOTS}/`)
} catch (e) {
  console.error(e)
  process.exitCode = 1
} finally {
  await browser.close()
}
