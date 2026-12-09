import { describe, expect, it } from 'vitest'
import { nextPath, withNext } from './nextPath'

function next(query: string) {
  return nextPath(new URLSearchParams(query))
}

describe('nextPath', () => {
  it('allows paths on this site', () => {
    expect(next('next=/invite/abc')).toBe('/invite/abc')
    expect(next('next=%2Fprogress')).toBe('/progress')
  })

  it('falls back to / when missing or unsafe', () => {
    expect(next('')).toBe('/')
    expect(next('next=')).toBe('/')
    expect(next('next=https://evil.example')).toBe('/')
    expect(next('next=//evil.example')).toBe('/')
    expect(next('next=/%5Cevil.example')).toBe('/')
    expect(next('next=invite/abc')).toBe('/')
  })
})

describe('withNext', () => {
  it('adds the next path to a link', () => {
    expect(withNext('/signup', '/invite/abc')).toBe('/signup?next=%2Finvite%2Fabc')
    expect(withNext('/signup', '/')).toBe('/signup')
  })
})
