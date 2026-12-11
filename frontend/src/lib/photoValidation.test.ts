import { describe, expect, it } from 'vitest'
import { checkPhotoFile } from './photoValidation'

describe('checkPhotoFile', () => {
  it('accepts a small image', () => {
    expect(checkPhotoFile(new File(['x'], 'a.png', { type: 'image/png' }))).toBeNull()
  })

  it('rejects SVG images, which can contain scripts', () => {
    expect(checkPhotoFile(new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' }))).toMatch(/JPG, PNG/)
  })

  it('rejects files that are not images', () => {
    expect(checkPhotoFile(new File(['x'], 'a.pdf', { type: 'application/pdf' }))).toMatch(/image/)
  })

  it('rejects images over 2 MB', () => {
    const big = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'a.png', { type: 'image/png' })
    expect(checkPhotoFile(big)).toMatch(/too big/)
  })
})
