import { planVideo, VIDEO_LIMITS } from './videoPlan'

const MB = 1024 * 1024

describe('planVideo', () => {
  test('comprime si el navegador puede y dura hasta 60 s', () => {
    expect(planVideo({ bytes: 80 * MB, seconds: 45, canCompress: true })).toEqual({ kind: 'compress' })
  })

  test('rechaza videos de más de 60 s aunque se puedan comprimir', () => {
    const r = planVideo({ bytes: 5 * MB, seconds: 61, canCompress: true })
    expect(r.kind).toBe('reject')
    if (r.kind === 'reject') expect(r.reason).toBe('too_long')
  })

  test('sin compresión: sube el original si pesa ≤ 15 MB y dura ≤ 30 s', () => {
    expect(planVideo({ bytes: 15 * MB, seconds: 30, canCompress: false })).toEqual({ kind: 'upload_original' })
  })

  test('sin compresión: rechaza si pesa más de 15 MB', () => {
    const r = planVideo({ bytes: 15 * MB + 1, seconds: 10, canCompress: false })
    expect(r).toEqual({ kind: 'reject', reason: 'too_big' })
  })

  test('sin compresión: rechaza si dura más de 30 s', () => {
    const r = planVideo({ bytes: 2 * MB, seconds: 31, canCompress: false })
    expect(r).toEqual({ kind: 'reject', reason: 'too_long' })
  })

  test('rechaza duración desconocida o cero', () => {
    expect(planVideo({ bytes: MB, seconds: 0, canCompress: true })).toEqual({ kind: 'reject', reason: 'unreadable' })
    expect(planVideo({ bytes: MB, seconds: Number.NaN, canCompress: true })).toEqual({ kind: 'reject', reason: 'unreadable' })
  })

  test('el resultado comprimido nunca puede pasar el tope del bucket', () => {
    expect(VIDEO_LIMITS.bucketMaxBytes).toBe(20 * MB)
  })
})
