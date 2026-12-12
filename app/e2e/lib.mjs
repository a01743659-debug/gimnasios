// Ayudas compartidas por las pruebas de punta a punta (solo contra el Supabase LOCAL).
import { execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createClient } from '@supabase/supabase-js'
// Playwright viene preinstalado en la máquina (no en package.json): se carga con require.
export const { chromium, devices } = createRequire(import.meta.url)('playwright')

export const APP = process.env.APP_URL ?? 'http://localhost:5180'
export const SHOTS = process.env.SHOTS_DIR ?? 'e2e/capturas'
mkdirSync(SHOTS, { recursive: true })
export const status = JSON.parse(execSync('npx supabase status -o json', { cwd: '..', stdio: ['ignore', 'pipe', 'ignore'] }).toString())
if (!/127\.0\.0\.1|localhost/.test(status.API_URL)) throw new Error('Estas pruebas solo corren contra el Supabase local')
export const service = createClient(status.API_URL, status.SERVICE_ROLE_KEY, { auth: { persistSession: false } })
export const PASS = 'Prueba-123456'
const run = Date.now().toString(36)

let step = 0
export const ok = (msg) => console.log(`✓ ${++step}. ${msg}`)
export const done = () => console.log(`\nTODO BIEN: ${step} pasos. Capturas en ${SHOTS}/`)
export function expect(cond, msg) { if (!cond) throw new Error(`FALLÓ: ${msg}`) }

/** Crea una cuenta (como si se registrara) y devuelve un cliente con su sesión. */
export async function user(who, name) {
  const email = `${who}-${run}@prueba.local`
  const { data, error } = await service.auth.admin.createUser({ email, password: PASS, email_confirm: true, user_metadata: { full_name: name } })
  if (error) throw error
  const client = createClient(status.API_URL, status.ANON_KEY, { auth: { persistSession: false } })
  const s = await client.auth.signInWithPassword({ email, password: PASS })
  if (s.error) throw s.error
  return { id: data.user.id, email, client }
}

export async function call(u, fn, args) {
  const { data, error } = await u.client.rpc(fn, args)
  if (error || data?.ok === false) throw new Error(`${fn}: ${error?.message ?? data.error}`)
  return data
}

/** Equipo armado por la API: admin → head coach → coach con una alumna en A y otra en B. */
export async function team(label) {
  const admin = await user(`admin-${label}`, 'Admin')
  await service.from('profiles').update({ role: 'admin' }).eq('id', admin.id)
  const t = await call(admin, 'create_team', { p_name: `Equipo ${label} ${run}` })
  const head = await user(`head-${label}`, 'Head'); await call(head, 'redeem_code', { p_code: t.head_code })
  const coach = await user(`coach-${label}`, `Coach ${label}`)
  await call(coach, 'redeem_code', { p_code: await call(head, 'create_staff_invite', {}) })
  const { data: codes } = await coach.client.from('group_codes').select('group_code, code')
  const code = (g) => codes.find((c) => c.group_code === g).code
  const student = await user(`alumna-${label}`, `Alumna ${label}`)
  await call(student, 'redeem_code', { p_code: code('A') })
  const studentB = await user(`alumnab-${label}`, `Alumna B ${label}`)
  await call(studentB, 'redeem_code', { p_code: code('B') })
  return { coach, student, studentB }
}

export async function login(browser, u, viewport = { width: 1280, height: 860 }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  await page.goto(`${APP}/entrar`)
  await page.getByLabel('Correo').fill(u.email)
  await page.getByLabel('Contraseña').fill(PASS)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForURL((url) => !url.pathname.endsWith('/entrar'))
  return page
}
