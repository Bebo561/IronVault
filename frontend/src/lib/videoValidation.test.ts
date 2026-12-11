import { describe, expect, it } from 'vitest'
import { checkVideoFile } from './videoValidation'

describe('checkVideoFile', () => {
  it('accepts a video under 100 MB', () => {
    expect(checkVideoFile(new File(['x'], 'a.mp4', { type: 'video/mp4' }))).toBeNull()
    expect(checkVideoFile(new File(['x'], 'a.mov', { type: 'video/quicktime' }))).toBeNull()
  })

  it('rejects unusual video types', () => {
    expect(checkVideoFile(new File(['x'], 'a.avi', { type: 'video/x-msvideo' }))).toMatch(/MP4, MOV or WebM/)
  })

  it('rejects files that are not videos', () => {
    expect(checkVideoFile(new File(['x'], 'a.png', { type: 'image/png' }))).toMatch(/MP4, MOV or WebM/)
  })

  it('rejects videos over 100 MB', () => {
    const big = new File([new Uint8Array(100 * 1024 * 1024 + 1)], 'a.mp4', { type: 'video/mp4' })
    expect(checkVideoFile(big)).toMatch(/too big/)
  })
})
