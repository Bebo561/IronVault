import { describe, expect, it } from 'vitest'
import { checkExerciseForm, formatPrescription, formatSet, isValidRpe, logUnitFor } from './exerciseFormat'
import type { Exercise, ExerciseForm } from './exercises'
import { makeExercise } from '../test/trainingFixtures'

const form: ExerciseForm = { name: 'Squat', sets: 4, reps: 3, load: 140, loadUnit: 'kg', targetRpe: 8, notes: '' }

describe('formatPrescription', () => {
  it('shows sets, reps, load and RPE', () => {
    expect(formatPrescription(form)).toBe('4 × 3 @ 140 kg · RPE 8')
  })

  it('shows percentages and half RPEs', () => {
    expect(formatPrescription({ ...form, load: 72.5, loadUnit: '%', targetRpe: 7.5 })).toBe('4 × 3 @ 72.5% · RPE 7.5')
  })

  it('leaves out a missing load and RPE', () => {
    expect(formatPrescription({ ...form, load: 0, targetRpe: 0 })).toBe('4 × 3')
  })
})

describe('formatSet', () => {
  it('shows weight, reps and RPE', () => {
    expect(formatSet({ set: 1, weight: 142.5, reps: 3, rpe: 8.5, done: true }, 'kg')).toBe('142.5 kg × 3 @ RPE 8.5')
    expect(formatSet({ set: 1, weight: 315, reps: 5, rpe: 0, done: true }, 'lb')).toBe('315 lb × 5')
  })
})

describe('logUnitFor', () => {
  it('uses the last logged unit, then the coach’s unit, then the profile', () => {
    expect(logUnitFor(makeExercise({ loggedUnit: 'lb', loadUnit: 'kg' }), 'kg')).toBe('lb')
    expect(logUnitFor(makeExercise({ loadUnit: 'lb' }), 'kg')).toBe('lb')
    expect(logUnitFor(makeExercise({ loadUnit: '%' }), 'lb')).toBe('lb')
    expect(logUnitFor(makeExercise({ loadUnit: '%' } as Partial<Exercise>), undefined)).toBe('kg')
  })
})

describe('isValidRpe', () => {
  it('allows 0 and 5–10 in half steps', () => {
    expect([0, 5, 7.5, 10].every(isValidRpe)).toBe(true)
    expect([4.5, 10.5, 7.3].some(isValidRpe)).toBe(false)
  })
})

describe('checkExerciseForm', () => {
  it('accepts a good form', () => {
    expect(checkExerciseForm(form)).toBe('')
  })

  it.each([
    [{ name: '' }, 'name'],
    [{ sets: 0 }, 'Sets'],
    [{ reps: 101 }, 'Reps'],
    [{ load: 1501 }, 'Load'],
    [{ load: 101, loadUnit: '%' as const }, 'percentage'],
    [{ targetRpe: 4 }, 'RPE'],
  ])('rejects %o', (change, message) => {
    expect(checkExerciseForm({ ...form, ...change })).toContain(message)
  })
})
