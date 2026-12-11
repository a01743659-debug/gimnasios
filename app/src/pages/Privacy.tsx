import { Link } from 'react-router-dom'

// Texto base. El responsable (nombre y contacto) se completa antes de publicar: ver docs/despliegue.md.
const RESPONSABLE = import.meta.env.VITE_PRIVACY_OWNER as string | undefined

export default function Privacy() {
  return (
    <main className="max-w-2xl mx-auto p-6 pt-10 flex flex-col gap-4 text-[16px] leading-relaxed">
      <h1 className="font-display text-3xl font-bold">Aviso de privacidad</h1>
      <p><strong>Responsable:</strong> {RESPONSABLE ?? 'el equipo de entrenamiento al que te uniste.'}</p>
      <h2 className="font-display text-xl font-bold mt-2">Qué datos guardamos</h2>
      <ul className="list-disc pl-6">
        <li>Tu nombre y tu correo, para tu cuenta.</li>
        <li>Tu coach y tu grupo.</li>
        <li>Los ejercicios que marcas y los pesos, repeticiones o tiempos que anotas.</li>
      </ul>
      <h2 className="font-display text-xl font-bold mt-2">Para qué</h2>
      <p>Solo para mostrarte tu rutina, tu historial y para que tu coach siga tu avance. No vendemos ni compartimos tus datos con nadie más, y no usamos publicidad.</p>
      <h2 className="font-display text-xl font-bold mt-2">Quién los ve</h2>
      <p>Tú y tu coach. El head coach de tu equipo puede ver tu nombre. Ningún otro alumno ve tus datos.</p>
      <h2 className="font-display text-xl font-bold mt-2">Dónde se guardan</h2>
      <p>En Supabase (base de datos) y Cloudflare (la página), servicios que pueden guardar la información fuera de México.</p>
      <h2 className="font-display text-xl font-bold mt-2">Tus derechos</h2>
      <p>Puedes cambiar tu nombre o borrar tu cuenta y todos tus registros desde <Link className="underline" to="/perfil">Mi cuenta</Link>. Para cualquier otra solicitud, habla con tu coach o con el responsable.</p>
      <p><Link className="underline text-brand-dark" to="/">Volver</Link></p>
    </main>
  )
}
