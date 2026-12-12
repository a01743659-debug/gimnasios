// Videos guardados en el celular tras verlos una vez (plan D1, L9). La llave es la ruta del archivo,
// sin el token del enlace firmado; se descarga completo (sin pedidos por partes) y se reproduce
// desde una copia local, así funciona sin señal y aunque el enlace firmado haya vencido.
// Si iOS borra el almacenamiento, simplemente se vuelve a descargar.
import { videoUrl } from './api'
import { VIDEO_CACHE } from './offline'

const MAX_VIDEOS = 40
const keyFor = (path: string) => `/__videos/${path}`

/** Devuelve una dirección reproducible para el video; usa la copia local si existe. */
export async function videoSrc(path: string): Promise<string> {
  if (typeof caches === 'undefined') return videoUrl(path)
  const cache = await caches.open(VIDEO_CACHE)
  let res = await cache.match(keyFor(path))
  if (!res) {
    const fresh = await fetch(await videoUrl(path))
    if (!fresh.ok) throw new Error('No se pudo descargar el video.')
    const blob = await fresh.blob()
    res = new Response(blob, { headers: { 'Content-Type': blob.type || 'video/mp4' } })
    try {
      await cache.put(keyFor(path), res.clone())
      await trim(cache)
    } catch { /* sin espacio: se reproduce igual, solo no queda guardado */ }
  }
  return URL.createObjectURL(await res.blob())
}

async function trim(cache: Cache) {
  const keys = await cache.keys()
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_VIDEOS))) await cache.delete(k)
}
