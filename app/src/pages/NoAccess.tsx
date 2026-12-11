import { signOut } from '../lib/api'
import { Button } from '../ui/ui'

export default function NoAccess() {
  return (
    <main className="max-w-md mx-auto p-6 pt-14 flex flex-col gap-4">
      <h1 className="font-display text-3xl font-bold">Tu acceso está pausado</h1>
      <p className="text-muted text-[17px]">El head coach de tu equipo quitó tu acceso. Si crees que es un error, habla con él.</p>
      <Button variant="secondary" className="self-start" onClick={() => signOut()}>Cerrar sesión</Button>
    </main>
  )
}
