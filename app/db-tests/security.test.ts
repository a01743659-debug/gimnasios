import { execFileSync } from 'node:child_process'
import { buildTeam, groupCodes, makeDay, newAdmin, newUser, rpc, rpcError, service, todayMx } from './helpers'

type Team = Awaited<ReturnType<typeof buildTeam>>
let t: Team
let other: Team

beforeAll(async () => {
  t = await buildTeam('Fuerza MTY')
  other = await buildTeam('Otro gimnasio')
})

describe('L1 · cuentas nuevas y autopromoción', () => {
  test('una cuenta nueva nace "pending" aunque mande role=admin en sus metadatos', async () => {
    const u = await newUser('nuevo')
    const { data } = await u.client.from('profiles').select('role, coach_id, group_code').eq('id', u.id).single()
    expect(data).toEqual({ role: 'pending', coach_id: null, group_code: null })
  })

  test('nadie puede cambiar su propio rol, coach, grupo o estado', async () => {
    for (const patch of [{ role: 'coach' }, { coach_id: t.coach.id }, { group_code: 'A' }, { active: false }, { team_id: t.teamId }]) {
      const { error } = await t.studentA.client.from('profiles').update(patch).eq('id', t.studentA.id)
      expect(error, JSON.stringify(patch)).not.toBeNull()
    }
    const { data } = await service.from('profiles').select('role, group_code').eq('id', t.studentA.id).single()
    expect(data).toEqual({ role: 'student', group_code: 'A' })
  })

  test('sí puede cambiar su nombre', async () => {
    const { error } = await t.studentA.client.from('profiles').update({ full_name: 'Daniela Ruiz' }).eq('id', t.studentA.id)
    expect(error).toBeNull()
    const { data } = await service.from('profiles').select('full_name').eq('id', t.studentA.id).single()
    expect(data?.full_name).toBe('Daniela Ruiz')
  })
})

describe('L4 · canje de códigos', () => {
  test('el equipo queda armado: head coach, coach y alumnos en su grupo', async () => {
    const { data } = await service.from('profiles').select('id, role, team_id, coach_id, group_code').in('id', [t.head.id, t.coach.id, t.studentB.id])
    const byId = Object.fromEntries(data!.map((r) => [r.id, r]))
    expect(byId[t.head.id]).toMatchObject({ role: 'head_coach', team_id: t.teamId })
    expect(byId[t.coach.id]).toMatchObject({ role: 'coach', team_id: t.teamId })
    expect(byId[t.studentB.id]).toMatchObject({ role: 'student', team_id: t.teamId, coach_id: t.coach.id, group_code: 'B' })
  })

  test('los códigos tienen el formato acordado', async () => {
    expect(t.codes.A).toMatch(/^G-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/)
    const c = await rpc<string>(t.head, 'create_staff_invite', {})
    expect(c).toMatch(/^E-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/)
  })

  test('el canje acepta minúsculas y espacios', async () => {
    const u = await newUser('minus')
    await rpc(u, 'redeem_code', { p_code: `  ${t.codes.C.toLowerCase()} ` })
    const { data } = await service.from('profiles').select('group_code').eq('id', u.id).single()
    expect(data?.group_code).toBe('C')
  })

  test('un código de staff es de un solo uso', async () => {
    const code = await rpc<string>(t.head, 'create_staff_invite', {})
    await rpc(await newUser('c1'), 'redeem_code', { p_code: code })
    expect(await rpcError(await newUser('c2'), 'redeem_code', { p_code: code })).toMatch(/inválido|vencido/i)
  })

  test('un código de staff revocado o vencido no sirve', async () => {
    const code = await rpc<string>(t.head, 'create_staff_invite', {})
    await rpc(t.head, 'revoke_staff_invite', { p_code: code })
    expect(await rpcError(await newUser('rev'), 'redeem_code', { p_code: code })).toMatch(/inválido|vencido/i)
    const code2 = await rpc<string>(t.head, 'create_staff_invite', {})
    await service.from('staff_invites').update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq('code', code2)
    expect(await rpcError(await newUser('venc'), 'redeem_code', { p_code: code2 })).toMatch(/inválido|vencido/i)
  })

  test('solo una cuenta "pending" puede canjear (un alumno no se cambia de coach ni de rol solo)', async () => {
    const code = await rpc<string>(t.head, 'create_staff_invite', {})
    expect(await rpcError(t.studentA, 'redeem_code', { p_code: code })).toMatch(/ya perteneces/i)
    expect(await rpcError(t.studentA, 'redeem_code', { p_code: other.codes.A })).toMatch(/ya perteneces/i)
  })

  test('un head coach solo crea códigos de coach de su propio equipo; un coach o alumno no crea ninguno', async () => {
    expect(await rpcError(t.head, 'create_staff_invite', { p_team: other.teamId })).toMatch(/permiso/i)
    expect(await rpcError(t.head, 'create_staff_invite', { p_role: 'head_coach' })).toMatch(/permiso/i)
    expect(await rpcError(t.coach, 'create_staff_invite', {})).toMatch(/permiso/i)
    expect(await rpcError(t.studentA, 'create_team', { p_name: 'Pirata' })).toMatch(/permiso/i)
  })

  test('tras 5 intentos fallidos en una hora, se bloquea incluso un código válido', async () => {
    const u = await newUser('fuerza-bruta')
    for (let i = 0; i < 5; i++) await rpcError(u, 'redeem_code', { p_code: `G-AAAA-AAA${i + 2}` })
    expect(await rpcError(u, 'redeem_code', { p_code: t.codes.A })).toMatch(/demasiados intentos/i)
  })

  test('las funciones internas no se pueden llamar desde fuera', async () => {
    const { error } = await t.studentA.client.schema('private' as 'public').rpc('my_role')
    expect(error).not.toBeNull()
  })

  test('sin sesión no se puede canjear', async () => {
    const { createClient } = await import('@supabase/supabase-js')
    const anon = createClient(process.env.SB_URL!, process.env.SB_ANON!, { auth: { persistSession: false } })
    const { error } = await anon.rpc('redeem_code', { p_code: t.codes.A })
    expect(error).not.toBeNull()
  })

  test('un alumno no puede leer los códigos de grupo', async () => {
    expect(await groupCodes(t.studentA)).toEqual({})
  })
})

describe('aislamiento entre coaches, equipos y grupos', () => {
  test('un coach solo ve sus propios códigos de grupo, ni los del head coach ni los de otro equipo', async () => {
    const { data } = await t.coach.client.from('group_codes').select('coach_id')
    expect(data!.length).toBe(3)
    expect(new Set(data!.map((r) => r.coach_id))).toEqual(new Set([t.coach.id]))
  })

  test('un coach ve a sus alumnos y no a los de otro equipo', async () => {
    const { data } = await t.coach.client.from('profiles').select('id').eq('role', 'student')
    const ids = data!.map((r) => r.id)
    expect(ids).toEqual(expect.arrayContaining([t.studentA.id, t.studentB.id]))
    expect(ids).not.toContain(other.studentA.id)
  })

  test('el head coach ve a los alumnos de su equipo, no los de otro', async () => {
    const { data } = await t.head.client.from('profiles').select('id')
    const ids = data!.map((r) => r.id)
    expect(ids).toContain(t.studentA.id)
    expect(ids).not.toContain(other.studentA.id)
    expect(ids).not.toContain(other.coach.id)
  })

  test('un alumno no ve a otros alumnos', async () => {
    const { data } = await t.studentA.client.from('profiles').select('id')
    expect(data!.map((r) => r.id)).not.toContain(t.studentB.id)
  })

  test('un alumno no puede escribir rutinas ni ejercicios', async () => {
    const a = await t.studentA.client.from('routine_days').insert({ group_code: 'A', day: todayMx(), title: 'x' })
    expect(a.error).not.toBeNull()
    const b = await t.studentA.client.from('exercises').insert({ name: 'x', measure: 'reps' })
    expect(b.error).not.toBeNull()
  })

  test('el alumno ve la rutina de su grupo, no la de otro grupo ni la de otro coach', async () => {
    const day = todayMx(30)
    const a = await makeDay(t.coach, 'A', day)
    const b = await makeDay(t.coach, 'B', day)
    const o = await makeDay(other.coach, 'A', day)
    const { data } = await t.studentA.client.from('routine_days').select('id')
    const ids = data!.map((r) => r.id)
    expect(ids).toContain(a.dayId)
    expect(ids).not.toContain(b.dayId)
    expect(ids).not.toContain(o.dayId)
    const items = await t.studentA.client.from('routine_items').select('id')
    expect(items.data!.map((r) => r.id)).toContain(a.itemId)
    expect(items.data!.map((r) => r.id)).not.toContain(b.itemId)
  })

  test('un coach no puede editar rutinas de otro coach', async () => {
    const o = await makeDay(other.coach, 'C', todayMx(31))
    const { data } = await t.coach.client.from('routine_days').update({ title: 'hackeado' }).eq('id', o.dayId).select('id')
    expect(data).toEqual([])
  })
})

describe('L3 + L6 · registros del alumno', () => {
  let today: Awaited<ReturnType<typeof makeDay>>
  let todayB: Awaited<ReturnType<typeof makeDay>>
  let future: Awaited<ReturnType<typeof makeDay>>
  beforeAll(async () => {
    today = await makeDay(t.coach, 'A', todayMx())
    todayB = await makeDay(t.coach, 'B', todayMx())
    future = await makeDay(t.coach, 'A', todayMx(2))
  })

  test('"hoy" se calcula con la zona horaria del equipo (Ciudad de México)', async () => {
    expect(await rpc<string>(t.studentA, 'team_today')).toBe(todayMx())
  })

  test('el alumno registra la sesión de hoy de su grupo', async () => {
    const s = await t.studentA.client.from('workout_sessions').insert({ routine_day_id: today.dayId }).select('id').single()
    expect(s.error).toBeNull()
    const c = await t.studentA.client.from('item_checks').insert({ session_id: s.data!.id, routine_item_id: today.itemId })
    expect(c.error).toBeNull()
    const l = await t.studentA.client.from('set_logs').insert({ session_id: s.data!.id, routine_item_id: today.itemId, set_number: 1, weight_kg: 60, reps: 8 })
    expect(l.error).toBeNull()
  })

  test('no puede registrar un día de otro grupo ni un día futuro', async () => {
    const otherGroup = await t.studentA.client.from('workout_sessions').insert({ routine_day_id: todayB.dayId })
    expect(otherGroup.error).not.toBeNull()
    const fut = await t.studentA.client.from('workout_sessions').insert({ routine_day_id: future.dayId })
    expect(fut.error).not.toBeNull()
  })

  test('no puede registrar a nombre de otro alumno', async () => {
    const r = await t.studentB.client.from('workout_sessions').insert({ routine_day_id: todayB.dayId, student_id: t.studentA.id })
    expect(r.error).not.toBeNull()
  })

  test('no puede anotar un ejercicio que no es de ese día', async () => {
    const s = await t.studentB.client.from('workout_sessions').insert({ routine_day_id: todayB.dayId }).select('id').single()
    expect(s.error).toBeNull()
    const l = await t.studentB.client.from('set_logs').insert({ session_id: s.data!.id, routine_item_id: today.itemId, set_number: 1, weight_kg: 10, reps: 1 })
    expect(l.error).not.toBeNull()
  })

  test('C9 · el coach ve los pesos de sus alumnos; otro coach no; el coach no los modifica', async () => {
    const mine = await t.coach.client.from('set_logs').select('weight_kg').eq('routine_item_id', today.itemId)
    expect(mine.data!.map((r) => Number(r.weight_kg))).toContain(60)
    const theirs = await other.coach.client.from('set_logs').select('id').eq('routine_item_id', today.itemId)
    expect(theirs.data).toEqual([])
    const upd = await t.coach.client.from('set_logs').update({ weight_kg: 999 }).eq('routine_item_id', today.itemId).select('id')
    expect(upd.data ?? []).toEqual([])
  })

  test('L7 · un ejercicio con registros no se puede borrar del día (se archiva)', async () => {
    const del = await t.coach.client.from('routine_items').delete().eq('id', today.itemId)
    expect(del.error).not.toBeNull()
    const arch = await t.coach.client.from('routine_items').update({ archived: true }).eq('id', today.itemId).select('id')
    expect(arch.data).toHaveLength(1)
  })
})

describe('copiar día y semana', () => {
  test('copiar una semana crea días independientes y rechaza un destino con contenido', async () => {
    const coach = (await buildTeam('Copias')).coach
    const src = await makeDay(coach, 'C', '2027-01-04') // lunes
    const n = await rpc<number>(coach, 'copy_week', { p_group: 'C', p_from_monday: '2027-01-04', p_to_monday: '2027-01-11', p_to_group: 'C' })
    expect(n).toBe(1)
    const copy = await coach.client.from('routine_days').select('id, title').eq('day', '2027-01-11').eq('group_code', 'C').single()
    expect(copy.data?.title).toBe('Inferior')
    const items = await coach.client.from('routine_items').select('id, routine_blocks!inner(routine_day_id)').eq('routine_blocks.routine_day_id', copy.data!.id)
    expect(items.data).toHaveLength(1)
    await coach.client.from('routine_days').update({ title: 'Cambiado' }).eq('id', copy.data!.id)
    const orig = await coach.client.from('routine_days').select('title').eq('id', src.dayId).single()
    expect(orig.data?.title).toBe('Inferior')
    expect(await rpcError(coach, 'copy_week', { p_group: 'C', p_from_monday: '2027-01-04', p_to_monday: '2027-01-11', p_to_group: 'C' })).toMatch(/ya tiene/i)
  })

  test('el temporizador del bloque se guarda, se valida y se copia con el día', async () => {
    const coach = (await buildTeam('Temporizador')).coach
    const src = await makeDay(coach, 'A', '2027-03-01')
    const set = await coach.client.from('routine_blocks').update({ timer_work_sec: 15, timer_rest_sec: 0, timer_rounds: 3 }).eq('id', src.blockId)
    expect(set.error).toBeNull()
    const half = await coach.client.from('routine_blocks').update({ timer_rounds: null }).eq('id', src.blockId)
    expect(half.error).not.toBeNull()
    const tooLong = await coach.client.from('routine_blocks').update({ timer_work_sec: 9999 }).eq('id', src.blockId)
    expect(tooLong.error).not.toBeNull()
    const foreign = await other.coach.client.from('routine_blocks').update({ timer_work_sec: 30 }).eq('id', src.blockId).select('id')
    expect(foreign.data ?? []).toHaveLength(0)
    const copyId = await rpc<string>(coach, 'copy_day', { p_day_id: src.dayId, p_to_day: '2027-03-02', p_to_group: 'A' })
    const copy = await coach.client.from('routine_blocks').select('timer_work_sec, timer_rest_sec, timer_rounds').eq('routine_day_id', copyId).single()
    expect(copy.data).toEqual({ timer_work_sec: 15, timer_rest_sec: 0, timer_rounds: 3 })
  })

  test('no se puede copiar la rutina de otro coach', async () => {
    const o = await makeDay(other.coach, 'B', '2027-02-01')
    expect(await rpcError(t.coach, 'copy_day', { p_day_id: o.dayId, p_to_day: '2027-02-02', p_to_group: 'B' })).toMatch(/no encontrado|permiso/i)
  })
})

describe('L5 · quitar alumnos, regenerar códigos, desactivar coaches', () => {
  test('un alumno quitado queda "pending" y no puede volver con el mismo código hasta que lo readmitan', async () => {
    const team = await buildTeam('Quitar')
    await rpc(team.coach, 'remove_student', { p_student: team.studentA.id })
    const { data } = await service.from('profiles').select('role, coach_id').eq('id', team.studentA.id).single()
    expect(data).toEqual({ role: 'pending', coach_id: null })
    expect(await rpcError(team.studentA, 'redeem_code', { p_code: team.codes.A })).toMatch(/no puedes unirte/i)
    // El coach ya no puede leer su perfil, pero sí ve a quién quitó (con su nombre) para poder readmitirlo.
    const { data: blocks } = await team.coach.client.from('coach_blocks').select('student_id, student_name')
    expect(blocks).toEqual([{ student_id: team.studentA.id, student_name: 'alumnoA' }])
    await rpc(team.coach, 'readmit_student', { p_student: team.studentA.id })
    await rpc(team.studentA, 'redeem_code', { p_code: team.codes.A })
  })

  test('un coach no puede quitar alumnos de otro coach', async () => {
    expect(await rpcError(t.coach, 'remove_student', { p_student: other.studentB.id })).toMatch(/no encontrado|permiso/i)
  })

  test('al regenerar un código, el anterior deja de servir', async () => {
    const team = await buildTeam('Rotar')
    const fresh = await rpc<string>(team.coach, 'rotate_group_code', { p_group: 'A' })
    expect(fresh).not.toBe(team.codes.A)
    expect(await rpcError(await newUser('tarde'), 'redeem_code', { p_code: team.codes.A })).toMatch(/inválido|vencido/i)
    await rpc(await newUser('nuevo-codigo'), 'redeem_code', { p_code: fresh })
  })

  test('cambiar de grupo a un alumno cambia lo que ve', async () => {
    const team = await buildTeam('CambioGrupo')
    const b = await makeDay(team.coach, 'B', todayMx(40))
    await rpc(team.coach, 'set_student_group', { p_student: team.studentA.id, p_group: 'B' })
    const { data } = await team.studentA.client.from('routine_days').select('id')
    expect(data!.map((r) => r.id)).toContain(b.dayId)
  })

  test('un coach desactivado ya no edita, sus alumnos pasan a "pending" y sus códigos no sirven', async () => {
    const team = await buildTeam('Desactivar')
    await rpc(team.head, 'set_coach_active', { p_coach: team.coach.id, p_active: false })
    const ins = await team.coach.client.from('exercises').insert({ name: 'x', measure: 'reps' })
    expect(ins.error).not.toBeNull()
    const { data } = await service.from('profiles').select('role, pending_reason').eq('id', team.studentB.id).single()
    expect(data).toEqual({ role: 'pending', pending_reason: 'coach_inactive' })
    expect(await rpcError(await newUser('x'), 'redeem_code', { p_code: team.codes.A })).toMatch(/inválido|vencido/i)
  })

  test('un head coach no puede desactivar coaches de otro equipo', async () => {
    expect(await rpcError(t.head, 'set_coach_active', { p_coach: other.coach.id, p_active: false })).toMatch(/no encontrado|permiso/i)
  })
})

describe('L8 · videos privados en storage', () => {
  const blob = new Blob([new Uint8Array(1024)], { type: 'video/mp4' })

  test('el coach sube a su carpeta; no a la de otro', async () => {
    const ok = await t.coach.client.storage.from('exercise-videos').upload(`${t.coach.id}/x-1.mp4`, blob)
    expect(ok.error).toBeNull()
    const bad = await t.coach.client.storage.from('exercise-videos').upload(`${other.coach.id}/x-1.mp4`, blob)
    expect(bad.error).not.toBeNull()
  })

  test('el alumno ve los videos de su coach y no los de otro coach; no puede subir', async () => {
    await other.coach.client.storage.from('exercise-videos').upload(`${other.coach.id}/y-1.mp4`, blob)
    const mine = await t.studentA.client.storage.from('exercise-videos').createSignedUrl(`${t.coach.id}/x-1.mp4`, 60)
    expect(mine.error).toBeNull()
    const theirs = await t.studentA.client.storage.from('exercise-videos').createSignedUrl(`${other.coach.id}/y-1.mp4`, 60)
    expect(theirs.error).not.toBeNull()
    const up = await t.studentA.client.storage.from('exercise-videos').upload(`${t.coach.id}/z-1.mp4`, blob)
    expect(up.error).not.toBeNull()
  })

  test('el tamaño del video se toma de storage, no de lo que diga el celular', async () => {
    const ex = await t.coach.client.from('exercises').insert({ name: 'Con video', measure: 'reps' }).select('id').single()
    const path = `${t.coach.id}/${ex.data!.id}-1.mp4`
    await t.coach.client.storage.from('exercise-videos').upload(path, blob)
    const forged = await t.coach.client.from('exercises').update({ video_bytes: 1 }).eq('id', ex.data!.id)
    expect(forged.error).not.toBeNull()
    await rpc(t.coach, 'attach_exercise_video', { p_exercise: ex.data!.id, p_path: path })
    const { data } = await t.coach.client.from('exercises').select('video_path, video_bytes').eq('id', ex.data!.id).single()
    expect(data).toEqual({ video_path: path, video_bytes: 1024 })
  })

  test('no se puede ligar a un ejercicio un video de otra carpeta', async () => {
    const ex = await t.coach.client.from('exercises').insert({ name: 'Robo', measure: 'reps' }).select('id').single()
    expect(await rpcError(t.coach, 'attach_exercise_video', { p_exercise: ex.data!.id, p_path: `${other.coach.id}/y-1.mp4` })).toMatch(/no encontrado|permiso/i)
  })
})

describe('admin', () => {
  test('el admin crea equipos y recibe el código del head coach', async () => {
    const a = await newAdmin()
    const r = await rpc<{ team_id: string; head_code: string }>(a, 'create_team', { p_name: 'Nuevo' })
    expect(r.head_code).toMatch(/^E-/)
    expect(r.team_id).toMatch(/[0-9a-f-]{36}/)
  })
})

describe('Fase 5 · endurecimiento', () => {
  const sql = (q: string) =>
    execFileSync('psql', [process.env.SB_DB_URL!, '-tAc', q], { encoding: 'utf8' })

  test('M3 · un coach nuevo no ve lo que el alumno registró con su coach anterior', async () => {
    const team = await buildTeam('Cambio de coach')
    const day = await makeDay(team.coach, 'A', todayMx())
    const s = await team.studentA.client.from('workout_sessions').insert({ routine_day_id: day.dayId }).select('id').single()
    await team.studentA.client.from('set_logs').insert({ session_id: s.data!.id, routine_item_id: day.itemId, set_number: 1, weight_kg: 70, reps: 5 })
    await team.studentA.client.from('item_checks').insert({ session_id: s.data!.id, routine_item_id: day.itemId })
    await rpc(team.coach, 'remove_student', { p_student: team.studentA.id })
    await rpc(team.studentA, 'redeem_code', { p_code: other.codes.A })
    for (const table of ['workout_sessions', 'set_logs', 'item_checks']) {
      const col = table === 'workout_sessions' ? 'id' : 'session_id'
      const { data } = await other.coach.client.from(table).select(col).eq(col, s.data!.id)
      expect(data, table).toEqual([])
    }
    // El alumno sigue viendo su propio historial.
    const own = await team.studentA.client.from('set_logs').select('weight_kg').eq('session_id', s.data!.id)
    expect(own.data!.map((r) => Number(r.weight_kg))).toEqual([70])
  })

  test('M1 · no se puede subir otro video cuando la carpeta del coach ya llega a 300 MB', async () => {
    const team = await buildTeam('Cuota')
    const blob = new Blob([new Uint8Array(1024)], { type: 'video/mp4' })
    const first = await team.coach.client.storage.from('exercise-videos').upload(`${team.coach.id}/a-1.mp4`, blob)
    expect(first.error).toBeNull()
    sql(`update storage.objects set metadata = jsonb_set(metadata, '{size}', '314572800') where name = '${team.coach.id}/a-1.mp4'`)
    const second = await team.coach.client.storage.from('exercise-videos').upload(`${team.coach.id}/b-1.mp4`, blob)
    expect(second.error).not.toBeNull()
  })

  test('L2 · el alumno no puede marcar su sesión como terminada en el futuro', async () => {
    const team = await buildTeam('Fecha futura')
    const day = await makeDay(team.coach, 'A', todayMx())
    const s = await team.studentA.client.from('workout_sessions').insert({ routine_day_id: day.dayId }).select('id').single()
    const fut = await team.studentA.client.from('workout_sessions')
      .update({ completed_at: new Date(Date.now() + 86400000).toISOString() }).eq('id', s.data!.id).select('id')
    expect(fut.error ?? (fut.data!.length === 0 ? 'sin cambios' : null)).not.toBeNull()
    const now = await team.studentA.client.from('workout_sessions').update({ completed_at: new Date().toISOString() }).eq('id', s.data!.id).select('id')
    expect(now.data).toHaveLength(1)
  })

  test('el alumno sigue viendo su propio historial completo tras cambiar de grupo o de coach', async () => {
    const team = await buildTeam('Historial propio')
    const day = await makeDay(team.coach, 'A', todayMx())
    const s = await team.studentA.client.from('workout_sessions').insert({ routine_day_id: day.dayId }).select('id').single()
    await team.studentA.client.from('set_logs').insert({ session_id: s.data!.id, routine_item_id: day.itemId, set_number: 1, weight_kg: 100, reps: 5 })
    const history = async () => {
      const d = await team.studentA.client.from('routine_days').select('id').eq('id', day.dayId)
      const b = await team.studentA.client.from('routine_blocks').select('id').eq('id', day.blockId)
      const i = await team.studentA.client.from('routine_items').select('id').eq('id', day.itemId)
      const e = await team.studentA.client.from('exercises').select('name').eq('id', day.exerciseId)
      return [d.data?.length, b.data?.length, i.data?.length, e.data?.[0]?.name]
    }
    expect(await history()).toEqual([1, 1, 1, 'Sentadilla'])
    await rpc(team.coach, 'set_student_group', { p_student: team.studentA.id, p_group: 'B' })
    expect(await history()).toEqual([1, 1, 1, 'Sentadilla'])
    await rpc(team.coach, 'remove_student', { p_student: team.studentA.id })
    await rpc(team.studentA, 'redeem_code', { p_code: other.codes.A })
    expect(await history()).toEqual([1, 1, 1, 'Sentadilla'])
    // Pero no ve días de su grupo anterior en los que no entrenó.
    const notTrained = await makeDay(team.coach, 'A', todayMx(-1))
    const { data } = await team.studentA.client.from('routine_days').select('id').eq('id', notTrained.dayId)
    expect(data).toEqual([])
  })

  test('L7 · la función interna que crea códigos de grupo no se puede llamar desde fuera', async () => {
    const u = await newUser('l7')
    expect(await rpcError(u, 'ensure_group_codes', { p_coach: u.id })).not.toBe('')
    expect(sql(`select has_function_privilege('authenticated', 'private.ensure_group_codes(uuid)', 'execute')`).trim()).toBe('f')
  })
})
