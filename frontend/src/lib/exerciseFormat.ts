import type { Exercise, ExerciseForm, LoadUnit, SetLog } from './exercises'
import type { MainLift } from './progress'
import type { Units } from './users'

// Small helpers for showing and checking exercises. They don't talk to the
// backend, so they're easy to test.

/** Names to show for the big three lifts. */
export const LIFT_NAMES: Record<MainLift, string> = {
  squat: 'Squat',
  bench: 'Bench',
  deadlift: 'Deadlift',
}

/** Shows a number without extra zeros: 140 → "140", 142.5 → "142.5". */
export function formatNumber(n: number): string {
  return String(Number(n.toFixed(2)))
}

/** Shows a load like "140 kg" or "80%". */
export function formatLoad(load: number, unit: LoadUnit): string {
  return unit === '%' ? `${formatNumber(load)}%` : `${formatNumber(load)} ${unit}`
}

/** What the coach planned, e.g. "4 × 3 @ 140 kg · RPE 8". */
export function formatPrescription(ex: Pick<Exercise, 'sets' | 'reps' | 'load' | 'loadUnit' | 'targetRpe'>): string {
  let text = `${ex.sets} × ${ex.reps}`
  if (ex.load > 0) text += ` @ ${formatLoad(ex.load, ex.loadUnit)}`
  if (ex.targetRpe > 0) text += ` · RPE ${formatNumber(ex.targetRpe)}`
  return text
}

/** One logged set, e.g. "140 kg × 3 @ RPE 8". */
export function formatSet(set: SetLog, unit: string): string {
  let text = `${formatNumber(set.weight)} ${unit} × ${set.reps}`
  if (set.rpe > 0) text += ` @ RPE ${formatNumber(set.rpe)}`
  return text
}

/**
 * Which unit the lifter logs weights in: what they used last time, else the
 * coach's unit (if it's kg or lb), else the lifter's profile setting.
 */
export function logUnitFor(ex: Exercise, profileUnits: Units | undefined): Units {
  if (ex.loggedUnit) return ex.loggedUnit
  if (ex.loadUnit === 'kg' || ex.loadUnit === 'lb') return ex.loadUnit
  return profileUnits ?? 'kg'
}

/** RPE is 0 ("not given") or 5 to 10 in half steps. */
export function isValidRpe(rpe: number): boolean {
  return rpe === 0 || (rpe >= 5 && rpe <= 10 && Number.isInteger(rpe * 2))
}

/**
 * Checks what a coach typed for an exercise. Returns an error message, or ""
 * if it's fine. The backend checks the same things.
 */
export function checkExerciseForm(form: ExerciseForm): string {
  if (!form.name) return 'Please enter the exercise name.'
  if (!Number.isInteger(form.sets) || form.sets < 1 || form.sets > 20) return 'Sets must be between 1 and 20.'
  if (!Number.isInteger(form.reps) || form.reps < 1 || form.reps > 100) return 'Reps must be between 1 and 100.'
  const maxLoad = form.loadUnit === '%' ? 100 : 1500
  if (Number.isNaN(form.load) || form.load < 0 || form.load > maxLoad) {
    return form.loadUnit === '%' ? 'A percentage must be between 0 and 100.' : 'Load must be between 0 and 1500.'
  }
  if (Number.isNaN(form.targetRpe) || !isValidRpe(form.targetRpe)) {
    return 'Target RPE must be between 5 and 10, in steps of 0.5 (or leave it empty).'
  }
  return ''
}
