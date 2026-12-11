import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import { prepareVideo } from '../lib/compressVideo'
import { VIDEO_REJECT_MESSAGES } from '../lib/videoPlan'

const mb = (n: number) => (n / 1024 / 1024).toFixed(1) + ' MB'

function VideoTest() {
  const [status, setStatus] = useState<'idle' | 'working' | 'done' | 'error'>('idle')
  const [progress, setProgress] = useState(0)
  const [report, setReport] = useState('')
  const [url, setUrl] = useState<string | null>(null)

  async function onFile(file: File | undefined) {
    if (!file) return
    setStatus('working'); setProgress(0); setReport(''); setUrl(null)
    const t0 = performance.now()
    try {
      const r = await prepareVideo(file, setProgress)
      const secs = ((performance.now() - t0) / 1000).toFixed(1)
      const ua = navigator.userAgent
      if (!r.ok) {
        setStatus('error')
        setReport(`RESULTADO: rechazado (${r.plan.reason})\n${VIDEO_REJECT_MESSAGES[r.plan.reason]}\nOriginal: ${mb(file.size)} · ${file.type || 'sin tipo'}\nNavegador: ${ua}`)
        return
      }
      setUrl(URL.createObjectURL(r.blob))
      setStatus('done')
      setReport(
        `RESULTADO: ${r.compressed ? 'comprimido' : 'sin comprimir (el navegador no puede)'}\n` +
        `Antes: ${mb(r.originalBytes)} (${file.type || 'sin tipo'}) · Después: ${mb(r.blob.size)}\n` +
        `Duración: ${r.seconds.toFixed(1)} s · Tardó: ${secs} s\nNavegador: ${ua}`,
      )
    } catch (e) {
      setStatus('error')
      setReport(`RESULTADO: error\n${e instanceof Error ? e.message : String(e)}\nNavegador: ${navigator.userAgent}`)
    }
  }

  return (
    <main className="mx-auto flex max-w-md flex-col gap-5 p-5">
      <h1 className="font-display text-3xl font-bold">Prueba de video</h1>
      <p className="text-base text-muted">
        Graba o elige un video de un ejercicio (15–45 segundos). La app lo va a comprimir aquí mismo en tu
        celular. No se sube a ningún lado.
      </p>
      <label className="flex h-14 cursor-pointer items-center justify-center rounded-2xl bg-brand text-lg font-bold text-white">
        Elegir o grabar video
        <input type="file" accept="video/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {status === 'working' && (
        <div role="status" className="flex flex-col gap-2">
          <span className="font-semibold">Comprimiendo… {Math.round(progress * 100)}%</span>
          <div className="h-2 rounded-full bg-line"><div className="h-2 rounded-full bg-brand" style={{ width: `${progress * 100}%` }} /></div>
          <span className="text-sm text-muted">No cierres ni cambies de app mientras termina.</span>
        </div>
      )}
      {url && <video src={url} controls playsInline className="w-full rounded-2xl bg-black" />}
      {report && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-bold">{status === 'done' ? '¿Se ve bien el video?' : 'Algo salió mal'}</h2>
          <pre className="whitespace-pre-wrap rounded-xl border border-line bg-white p-3 text-sm">{report}</pre>
          <p className="text-sm text-muted">Copia este texto y mándamelo en el chat, junto con si el video se reproduce bien.</p>
        </section>
      )}
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><VideoTest /></StrictMode>)
