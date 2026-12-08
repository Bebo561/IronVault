import { describe, expect, it } from 'vitest'
import { makeProfile } from '../test/renderWithAuth'
import { convertStats, formatHeight, formatWeight, heightUnit, toEditable } from './profileFields'

describe('profileFields', () => {
  it('fills in blanks when copying a profile', () => {
    const editable = toEditable(makeProfile({ displayName: 'Ada', bestSquat: 140 }))
    expect(editable).toMatchObject({ displayName: 'Ada', photoUrl: '', bio: '', units: 'kg', bestSquat: 140, height: 0 })
  })

  it('formats weights and heights with their units', () => {
    expect(formatWeight(140, undefined)).toBe('140 kg')
    expect(formatWeight(315, 'lb')).toBe('315 lb')
    expect(formatHeight(178, 'kg')).toBe('178 cm')
    expect(heightUnit('lb')).toBe('in')
  })

  it('converts stats between kg and lb, keeping blanks blank', () => {
    const kg = { height: 180, bodyWeight: 90, bestSquat: 140, bestBench: 0, bestDeadlift: 200 }
    const lb = convertStats(kg, 'kg', 'lb')
    expect(lb).toEqual({ height: 70.9, bodyWeight: 198.4, bestSquat: 308.6, bestBench: 0, bestDeadlift: 440.9 })
    expect(convertStats(lb, 'lb', 'kg').bestSquat).toBe(140)
    expect(convertStats(kg, 'kg', 'kg')).toBe(kg)
  })
})
