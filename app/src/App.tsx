import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { homeFor } from './lib/access'
import type { Role } from './lib/types'
import { ForgotPassword, Login, NewPassword, Signup } from './pages/Auth'
import Join from './pages/Join'
import NoAccess from './pages/NoAccess'
import Privacy from './pages/Privacy'
import Profile from './pages/Profile'
import { CoachShell, StudentShell } from './pages/Shells'
import Today from './pages/Today'
import History from './pages/History'
import { ErrorState, Loading, PageTitle } from './ui/ui'

// Las pantallas del coach y del administrador se descargan solo cuando se abren:
// así el celular del alumno carga menos.
const Admin = lazy(() => import('./pages/Admin'))
const DayEditor = lazy(() => import('./pages/DayEditor'))
const Exercises = lazy(() => import('./pages/Exercises'))
const Students = lazy(() => import('./pages/Students'))
const TeamAccess = lazy(() => import('./pages/Team').then((m) => ({ default: m.TeamAccess })))
const Week = lazy(() => import('./pages/Week'))

/** Exige sesión y perfil cargado; si no hay sesión, manda a Entrar. */
function RequireSession() {
  const { session, profile, loading, error, recovering, reload } = useAuth()
  if (loading) return <Loading />
  if (!session) return <Navigate to="/entrar" replace />
  if (recovering) return <NewPassword />
  if (error || !profile) return <ErrorState title="No pudimos cargar tu cuenta" message={error ?? 'Intenta de nuevo.'} onRetry={reload} />
  return <Outlet />
}

/** Solo deja pasar a ciertos roles; a los demás los manda a su inicio. */
function Only({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { profile } = useAuth()
  if (!profile!.active || !roles.includes(profile!.role)) return <Navigate to={homeFor(profile!)} replace />
  return <>{children}</>
}

/** Elige el marco de navegación según el rol. */
function RoleShell() {
  const { profile } = useAuth()
  if (profile!.role === 'student') return <StudentShell />
  if (profile!.role === 'coach' || profile!.role === 'head_coach') return <CoachShell />
  return <main className="max-w-lg mx-auto p-6"><Outlet /></main>
}

function Home() {
  const { profile } = useAuth()
  return <Navigate to={homeFor(profile!)} replace />
}

function HeadCoachTeam() {
  const { profile } = useAuth()
  return (
    <div className="max-w-3xl">
      <PageTitle sub="Da acceso a tus coaches o quítaselo.">Equipo</PageTitle>
      <TeamAccess teamId={profile!.team_id!} myId={profile!.id} />
    </div>
  )
}

const STAFF: Role[] = ['coach', 'head_coach']

export function AppRoutes() {
  return (
    <Suspense fallback={<Loading />}>
    <Routes>
      <Route path="/entrar" element={<Login />} />
      <Route path="/crear-cuenta" element={<Signup />} />
      <Route path="/recuperar" element={<ForgotPassword />} />
      <Route path="/privacidad" element={<Privacy />} />
      <Route element={<RequireSession />}>
        <Route path="/" element={<Home />} />
        <Route path="/nueva-contrasena" element={<NewPassword />} />
        <Route path="/unirme" element={<Only roles={['pending']}><Join /></Only>} />
        <Route path="/sin-acceso" element={<NoAccess />} />
        <Route path="/admin" element={<Only roles={['admin']}><Admin /></Only>} />
        <Route element={<RoleShell />}>
          <Route path="/hoy" element={<Only roles={['student']}><Today /></Only>} />
          <Route path="/historial" element={<Only roles={['student']}><History /></Only>} />
          <Route path="/historial/:id" element={<Only roles={['student']}><History /></Only>} />
          <Route path="/semana" element={<Only roles={STAFF}><Week /></Only>} />
          <Route path="/semana/dia/:id" element={<Only roles={STAFF}><DayEditor /></Only>} />
          <Route path="/ejercicios" element={<Only roles={STAFF}><Exercises /></Only>} />
          <Route path="/alumnos" element={<Only roles={STAFF}><Students /></Only>} />
          <Route path="/alumnos/:id" element={<Only roles={STAFF}><Students /></Only>} />
          <Route path="/alumnos/:id/sesion/:sessionId" element={<Only roles={STAFF}><Students /></Only>} />
          <Route path="/equipo" element={<Only roles={['head_coach']}><HeadCoachTeam /></Only>} />
          <Route path="/perfil" element={<Profile />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  )
}
