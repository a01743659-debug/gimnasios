// Entrar, crear cuenta, recuperar contraseña y poner una nueva.
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AppError, friendly, requestPasswordReset, setNewPassword, signIn, signUp } from '../lib/api'
import { Alert, Button, Field } from '../ui/ui'

function AuthShell({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <main className="max-w-sm mx-auto p-6 pt-14 flex flex-col gap-5">
      <p className="font-display font-bold text-brand text-lg">Rutinas</p>
      <div>
        <h1 className="font-display text-3xl font-bold">{title}</h1>
        {sub && <p className="text-muted mt-1">{sub}</p>}
      </div>
      {children}
    </main>
  )
}

function useSubmit(action: () => Promise<void>) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function run(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try { await action() } catch (err) { setError(friendly(err)) } finally { setBusy(false) }
  }
  return { busy, error, run }
}

export function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const navigate = useNavigate()
  const { busy, error, run } = useSubmit(async () => {
    if (!email || !password) throw new AppError('Escribe tu correo y tu contraseña.')
    await signIn(email, password)
    navigate('/', { replace: true })
  })
  return (
    <AuthShell title="Entrar" sub="Tu coach arma la semana; tú sigues la rutina de hoy.">
      <form onSubmit={run} className="flex flex-col gap-4" noValidate>
        <Field label="Correo" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Contraseña" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" busy={busy}>Entrar</Button>
      </form>
      <div className="flex flex-col gap-2 text-[15px]">
        <Link className="text-brand-dark underline" to="/recuperar">Olvidé mi contraseña</Link>
        <span>¿Primera vez? <Link className="text-brand-dark underline font-semibold" to="/crear-cuenta">Crear cuenta</Link></span>
      </div>
    </AuthShell>
  )
}

export function Signup() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accepted, setAccepted] = useState(false)
  const navigate = useNavigate()
  const { busy, error, run } = useSubmit(async () => {
    if (!name.trim()) throw new AppError('Escribe tu nombre para que tu coach te reconozca.')
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw new AppError('Revisa tu correo.')
    if (password.length < 8) throw new AppError('La contraseña debe tener al menos 8 caracteres.')
    if (!accepted) throw new AppError('Necesitas aceptar el aviso de privacidad.')
    await signUp(name, email, password)
    navigate('/', { replace: true })
  })
  return (
    <AuthShell title="Crear cuenta" sub="Después te pediremos el código que te dio tu coach.">
      <form onSubmit={run} className="flex flex-col gap-4" noValidate>
        <Field label="Nombre y apellido" autoComplete="name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        <Field label="Correo" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Contraseña" type="password" autoComplete="new-password" hint="Al menos 8 caracteres." value={password} onChange={(e) => setPassword(e.target.value)} />
        <label className="flex gap-3 items-start text-[15px]">
          <input type="checkbox" className="mt-1 size-5 accent-brand" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
          <span>Acepto el <Link className="underline" to="/privacidad" target="_blank">aviso de privacidad</Link>. Mi coach podrá ver mis entrenamientos y pesos.</span>
        </label>
        {error && <Alert>{error}</Alert>}
        <Button type="submit" busy={busy}>Crear cuenta</Button>
      </form>
      <p className="text-[15px]">¿Ya tienes cuenta? <Link className="text-brand-dark underline font-semibold" to="/entrar">Entrar</Link></p>
    </AuthShell>
  )
}

export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const { busy, error, run } = useSubmit(async () => {
    if (!email.trim()) throw new AppError('Escribe tu correo.')
    await requestPasswordReset(email)
    setSent(true)
  })
  return (
    <AuthShell title="Recuperar contraseña" sub="Te mandamos un enlace para poner una nueva.">
      {sent ? (
        <Alert tone="ok">Si hay una cuenta con ese correo, te llegará un enlace en unos minutos. Revisa también la carpeta de spam.</Alert>
      ) : (
        <form onSubmit={run} className="flex flex-col gap-4" noValidate>
          <Field label="Correo" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <Alert>{error}</Alert>}
          <Button type="submit" busy={busy}>Mandar enlace</Button>
        </form>
      )}
      <Link className="text-brand-dark underline text-[15px]" to="/entrar">Volver a entrar</Link>
    </AuthShell>
  )
}

export function NewPassword() {
  const [password, setPassword] = useState('')
  const navigate = useNavigate()
  const { busy, error, run } = useSubmit(async () => {
    if (password.length < 8) throw new AppError('La contraseña debe tener al menos 8 caracteres.')
    await setNewPassword(password)
    navigate('/', { replace: true })
  })
  return (
    <AuthShell title="Nueva contraseña">
      <form onSubmit={run} className="flex flex-col gap-4" noValidate>
        <Field label="Nueva contraseña" type="password" autoComplete="new-password" hint="Al menos 8 caracteres." value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" busy={busy}>Guardar</Button>
      </form>
    </AuthShell>
  )
}
