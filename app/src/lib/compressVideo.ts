import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  canEncodeVideo,
} from 'mediabunny'
import { planVideo, type VideoPlan } from './videoPlan'

/** Lado corto del video de salida, en píxeles (~720p: se ve bien la técnica). */
const SHORT_SIDE = 720
/** ~1.2 Mbps → unos 3 MB por cada 20 s (medido con un clip de 1080×1920). */
const BITRATE = 1_200_000

export type PreparedVideo =
  | { ok: true; blob: Blob; compressed: boolean; seconds: number; originalBytes: number }
  | { ok: false; plan: Extract<VideoPlan, { kind: 'reject' }> }

async function readSeconds(file: Blob): Promise<{ input: Input; seconds: number }> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    return { input, seconds: await input.computeDuration() }
  } catch {
    return { input, seconds: Number.NaN }
  }
}

async function browserCanCompress(): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined') return false
  try {
    return await canEncodeVideo('avc', { width: 720, height: 1280, bitrate: BITRATE })
  } catch {
    return false
  }
}

/**
 * Prepara un video del coach para subirlo: lo comprime a ~720p sin audio en el navegador
 * o, si el navegador no puede, deja pasar el original solo si es corto y ligero.
 */
export async function prepareVideo(file: File, onProgress?: (p: number) => void): Promise<PreparedVideo> {
  const { input, seconds } = await readSeconds(file)
  const plan = planVideo({ bytes: file.size, seconds, canCompress: await browserCanCompress() })
  if (plan.kind === 'reject') return { ok: false, plan }
  if (plan.kind === 'upload_original') {
    return { ok: true, blob: file, compressed: false, seconds, originalBytes: file.size }
  }

  const track = await input.getPrimaryVideoTrack()
  if (!track) return { ok: false, plan: { kind: 'reject', reason: 'unreadable' } }
  const landscape = track.displayWidth >= track.displayHeight
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
  const conversion = await Conversion.init({
    input,
    output,
    video: {
      ...(landscape ? { height: SHORT_SIDE } : { width: SHORT_SIDE }),
      codec: 'avc',
      bitrate: BITRATE,
      frameRate: 30,
      forceTranscode: true,
    },
    audio: { discard: true },
  })
  if (!conversion.isValid) return { ok: false, plan: { kind: 'reject', reason: 'unreadable' } }
  if (onProgress) conversion.onProgress = (p) => onProgress(p)
  await conversion.execute()
  const buffer = (output.target as BufferTarget).buffer
  if (!buffer) return { ok: false, plan: { kind: 'reject', reason: 'unreadable' } }
  return { ok: true, blob: new Blob([buffer], { type: 'video/mp4' }), compressed: true, seconds, originalBytes: file.size }
}
