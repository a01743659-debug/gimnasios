// Alumnos del coach (docs/diseno.md): quién entrenó hoy, códigos de grupo, cambiar de grupo,
// quitar/readmitir y el historial de cada alumno (solo lectura).
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import {
  friendly, getMyGroupCodes, getPersonName, listMyStudents, listRemovedStudents, readmitStudent, removeStudent,
  rotateGroupCode, sessionsOn, setStudentGroup, teamToday, type RemovedStudent, type Student, type TodayStatus,
} from '../lib/api'
import { GROUP_LABEL, GROUPS, type Group } from '../lib/types'
import { Alert, Button, Card, CodeBox, ConfirmDialog, EmptyState, ErrorState, GroupPill, Loading, Modal, PageTitle, Pill, Select } from '../ui/ui'
import { SessionList, SessionView } from './History'

type Data = { students: Student[]; today: TodayStatus[]; removed: RemovedStudent[]; codes: Partial<Record<Group, string>> }

export default function Students() {
  const { id, sessionId } = useParams()
  if (id && sessionId) return <SessionView sessionId={sessionId} back={{ to: `/alumnos/${id}`, label: 'Historial del alumno' }} />
  if (id) return <StudentHistory id={id} />
  return <StudentList />
}

function StudentList() {
  const { profile } = useAuth()
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [editing, setEditing] = useState<Student | null>(null)
  const [rotating, setRotating] = useState<Group | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const date = await teamToday()
      const [students, today, removed, codes] = await Promise.all([listMyStudents(profile!.id), sessionsOn(date), listRemovedStudents(), getMyGroupCodes()])
      setData({ students, today, removed, codes })
    } catch (e) { setError(friendly(e)) }
  }, [profile])
  useEffect(() => { void load() }, [load])

  if (error) return <ErrorState title="No se pudieron cargar tus alumnos" message={error} onRetry={load} />
  if (!data) return <Loading label="Cargando alumnos…" />

  const statusOf = (sid: string) => data.today.find((t) => t.student_id === sid)
  const trained = data.students.filter((s) => statusOf(s.id)?.completed_at).length

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <PageTitle sub={data.students.length ? `Hoy completaron su rutina ${trained} de ${data.students.length}` : undefined}>Alumnos</PageTitle>
      {notice && <Alert tone="ok">{notice}</Alert>}

      {data.students.length === 0 && (
        <EmptyState title="Aún no tienes alumnos" message="Comparte el código de su grupo (abajo). Al registrarse y escribirlo, aparecerán aquí." />
      )}
      {GROUPS.map((g) => {
        const list = data.students.filter((s) => s.group_code === g)
        if (!list.length) return null
        return (
          <section key={g} aria-label={`Grupo ${g} · ${GROUP_LABEL[g]}`} className="flex flex-col gap-2">
            <h2 className="font-display text-xl font-bold">Grupo {g} · {GROUP_LABEL[g]} <span className="text-muted font-normal text-base">({list.length})</span></h2>
            <ul className="flex flex-col gap-2">
              {list.map((s) => {
                const st = statusOf(s.id)
                return (
                  <li key={s.id} aria-label={s.full_name || 'Sin nombre'} className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-3">
                    <span className="font-semibold flex-1 min-w-40">{s.full_name || 'Sin nombre'}</span>
                    {st?.completed_at ? <Pill tone="ok">Entrenó hoy ✓</Pill> : st ? <Pill tone="warn">Empezó hoy</Pill> : <Pill>Sin entrenar hoy</Pill>}
                    <Link to={`/alumnos/${s.id}`} className="min-h-11 px-3 inline-flex items-center rounded-xl font-semibold text-[15px] border border-line hover:bg-slate-50">Ver historial</Link>
                    <Button variant="ghost" aria-label={`Más opciones de ${s.full_name}`} onClick={() => setEditing(s)}>Más</Button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}

      <section aria-label="Códigos de grupo" className="flex flex-col gap-2">
        <h2 className="font-display text-xl font-bold">Códigos de grupo</h2>
        <p className="text-muted text-[15px]">Cada alumno se registra y escribe el código de su grupo. Regenerar hace que el anterior deje de servir; quienes ya entraron no se ven afectados.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {GROUPS.map((g) => (
            <Card key={g} className="flex flex-col gap-2">
              <div><GroupPill group={g} /></div>
              {data.codes[g] ? <CodeBox code={data.codes[g]!} label={`Código del grupo ${g}`} /> : <p className="text-muted">Sin código</p>}
              <Button variant="ghost" className="self-start" onClick={() => setRotating(g)}>Regenerar</Button>
            </Card>
          ))}
        </div>
      </section>

      {data.removed.length > 0 && (
        <section aria-label="Alumnos quitados" className="flex flex-col gap-2">
          <h2 className="font-display text-xl font-bold">Alumnos quitados</h2>
          <p className="text-muted text-[15px]">No pueden volver a unirse contigo hasta que los readmitas.</p>
          <ul className="flex flex-col gap-2">
            {data.removed.map((r) => (
              <li key={r.student_id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-3">
                <span className="flex-1 font-semibold">{r.student_name || 'Sin nombre'}</span>
                <Button variant="secondary" onClick={async () => {
                  try {
                    await readmitStudent(r.student_id)
                    setNotice(`${r.student_name || 'El alumno'} ya puede volver a unirse con el código de su grupo.`)
                    await load()
                  } catch (e) { setError(friendly(e)) }
                }}>Readmitir</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {editing && <StudentOptions student={editing} onClose={() => setEditing(null)}
        onChanged={async (msg) => { setEditing(null); setNotice(msg); await load() }} />}
      {rotating && <RotateDialog group={rotating} onClose={() => setRotating(null)}
        onDone={async (code) => { setRotating(null); setNotice(`Nuevo código del grupo ${rotating}: ${code}`); await load() }} />}
    </div>
  )
}

function StudentOptions({ student, onClose, onChanged }: { student: Student; onClose: () => void; onChanged: (msg: string) => void }) {
  const [group, setGroup] = useState<Group>(student.group_code)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const name = student.full_name || 'Sin nombre'

  async function act(fn: () => Promise<void>, msg: string) {
    setBusy(true); setError(null)
    try { await fn(); onChanged(msg) } catch (e) { setError(friendly(e)); setBusy(false); setConfirmRemove(false) }
  }

  return (
    <>
      <Modal open={!confirmRemove} title={name} onClose={onClose}>
        <div className="flex flex-col gap-4">
          <Select label="Grupo" value={group} onChange={(e) => setGroup(e.target.value as Group)}>
            {GROUPS.map((g) => <option key={g} value={g}>{g} · {GROUP_LABEL[g]}</option>)}
          </Select>
          <p className="text-[14px] text-muted">Desde hoy verá la rutina del grupo elegido. Su historial no cambia.</p>
          {error && <Alert>{error}</Alert>}
          <Button busy={busy} disabled={group === student.group_code}
            onClick={() => act(() => setStudentGroup(student.id, group), `${name} ahora está en el grupo ${group} · ${GROUP_LABEL[group]}.`)}>Cambiar de grupo</Button>
          <Button variant="danger" onClick={() => setConfirmRemove(true)}>Quitar alumno</Button>
        </div>
      </Modal>
      <ConfirmDialog open={confirmRemove} title={`¿Quitar a ${name}?`} busy={busy}
        message="Dejará de ver tus rutinas y tú dejarás de ver su historial. No podrá volver a unirse contigo hasta que lo readmitas."
        confirmLabel="Quitar alumno" onCancel={() => setConfirmRemove(false)}
        onConfirm={() => act(() => removeStudent(student.id), `Quitaste a ${name}.`)} />
    </>
  )
}

function RotateDialog({ group, onClose, onDone }: { group: Group; onClose: () => void; onDone: (code: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <Modal open title={`¿Regenerar el código del grupo ${group}?`} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <p>El código actual dejará de servir para nuevos alumnos. Los que ya están en el grupo no se ven afectados.</p>
        {error && <Alert>{error}</Alert>}
        <Button busy={busy} onClick={async () => {
          setBusy(true); setError(null)
          try { onDone(await rotateGroupCode(group)) } catch (e) { setError(friendly(e)); setBusy(false) }
        }}>Regenerar código</Button>
        <Button variant="ghost" onClick={onClose}>Cancelar</Button>
      </div>
    </Modal>
  )
}

function StudentHistory({ id }: { id: string }) {
  const [name, setName] = useState<string | null>(null)
  useEffect(() => { getPersonName(id, 'Alumno').then(setName).catch(() => setName('')) }, [id])
  return (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Link to="/alumnos" className="min-h-11 inline-flex items-center font-semibold text-brand-dark">‹ Alumnos</Link>
      <PageTitle sub="Solo lectura: sus sesiones y los pesos que anotó.">{name ?? '…'}</PageTitle>
      <SessionList studentId={id} linkTo={(s) => `/alumnos/${id}/sesion/${s}`}
        empty={{ title: 'Aún no tiene sesiones', message: 'Cuando marque o anote algo en su rutina, aparecerá aquí.' }} />
    </div>
  )
}
