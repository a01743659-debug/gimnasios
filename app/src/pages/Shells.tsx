// Marcos de navegación (docs/diseno.md): alumno con barra inferior, coach con menú lateral.
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'

const tab = ({ isActive }: { isActive: boolean }) =>
  `flex-1 min-h-14 flex items-center justify-center text-[14px] font-semibold ${isActive ? 'text-brand-dark' : 'text-muted'}`

export function StudentShell() {
  return (
    <div className="min-h-dvh pb-20">
      <main className="max-w-lg mx-auto p-4 pt-6"><Outlet /></main>
      <nav aria-label="Principal" className="fixed bottom-0 inset-x-0 bg-white border-t border-line flex pb-[env(safe-area-inset-bottom)]">
        <NavLink to="/hoy" className={tab}>Hoy</NavLink>
        <NavLink to="/historial" className={tab}>Historial</NavLink>
        <NavLink to="/perfil" className={tab}>Perfil</NavLink>
      </nav>
    </div>
  )
}

const item = ({ isActive }: { isActive: boolean }) =>
  `min-h-11 px-3 rounded-xl flex items-center font-semibold text-[15px] whitespace-nowrap ${isActive ? 'bg-brand-soft text-brand-dark' : 'text-ink hover:bg-slate-100'}`

export function CoachShell() {
  const { profile } = useAuth()
  return (
    <div className="min-h-dvh md:flex">
      <nav aria-label="Principal" className="bg-white border-b md:border-b-0 md:border-r border-line md:w-56 md:min-h-dvh p-3 flex md:flex-col gap-1 overflow-x-auto md:sticky md:top-0">
        <span className="hidden md:block font-display font-bold text-brand text-lg px-3 py-2">Rutinas</span>
        <NavLink to="/semana" className={item}>Semana</NavLink>
        <NavLink to="/ejercicios" className={item}>Ejercicios</NavLink>
        <NavLink to="/alumnos" className={item}>Alumnos</NavLink>
        {profile?.role === 'head_coach' && <NavLink to="/equipo" className={item}>Equipo</NavLink>}
        <NavLink to="/perfil" className={item}>Perfil</NavLink>
      </nav>
      <main className="flex-1 min-w-0 p-4 md:p-8"><Outlet /></main>
    </div>
  )
}
