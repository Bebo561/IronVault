import { apiFetch } from './api'
import type { PersonalRecord } from './progress'
import type { Units } from './users'

/** How a coach writes an exercise's load: kilograms, pounds or % of 1-rep max. */
export type LoadUnit = 'kg' | 'lb' | '%'

/** What the lifter did for one set (Go: models.SetLog). */
export interface SetLog {
  /** Which set: 1, 2, 3, ... */
  set: number
  weight: number
  reps: number
  /** 0 means "not given". */
  rpe: number
  done: boolean
}

/** One line of a day's program (Go: models.Exercise in backend/internal/models/exercise.go). */
export interface Exercise {
  id: string
  blockId: string
  traineeId: string
  week: number
  day: number
  /** Position on the day: 1, 2, 3, ... */
  order: number

  // What the coach planned.
  name: string
  sets: number
  reps: number
  /** 0 means "no load given". */
  load: number
  loadUnit: LoadUnit
  /** 0 means "no RPE given". */
  targetRpe: number
  notes: string

  // What the lifter did.
  logged: SetLog[] | null
  /** The unit of the logged weights ("" if nothing logged yet). */
  loggedUnit: Units | ''
  loggedAt: string
  createdAt: string
}

/** What a coach fills in to add or edit an exercise (Go: models.ExerciseRequest). */
export interface ExerciseForm {
  name: string
  sets: number
  reps: number
  load: number
  loadUnit: LoadUnit
  targetRpe: number
  notes: string
}

const COACH = '/api/v1/coach'

function exercisePath(exerciseId: string, prefix = COACH): string {
  return `${prefix}/exercises/${encodeURIComponent(exerciseId)}`
}

/** Adds an exercise to the end of a day's program (coach only). */
export function createExercise(blockId: string, week: number, day: number, form: ExerciseForm): Promise<Exercise> {
  return apiFetch<Exercise>(
    `${COACH}/workout-blocks/${encodeURIComponent(blockId)}/weeks/${week}/days/${day}/exercises`,
    { method: 'POST', body: JSON.stringify(form) },
  )
}

/** Changes an exercise (coach only). */
export function updateExercise(exerciseId: string, form: ExerciseForm): Promise<Exercise> {
  return apiFetch<Exercise>(exercisePath(exerciseId), { method: 'PUT', body: JSON.stringify(form) })
}

/** Deletes an exercise and anything the lifter logged for it (coach only). */
export function deleteExercise(exerciseId: string): Promise<void> {
  return apiFetch<void>(exercisePath(exerciseId), { method: 'DELETE' })
}

/** Moves an exercise up or down the day. Returns the day's exercises in their new order. */
export function moveExercise(exerciseId: string, direction: 'up' | 'down'): Promise<Exercise[]> {
  return apiFetch<Exercise[]>(`${exercisePath(exerciseId)}/move`, {
    method: 'PUT',
    body: JSON.stringify({ direction }),
  })
}

/**
 * Copies a week's program into other weeks (coach only).
 * This REPLACES whatever was planned in those weeks.
 */
export function copyWeek(blockId: string, week: number, toWeeks: number[]): Promise<{ copied: number }> {
  return apiFetch<{ copied: number }>(`${COACH}/workout-blocks/${encodeURIComponent(blockId)}/weeks/${week}/copy`, {
    method: 'POST',
    body: JSON.stringify({ toWeeks }),
  })
}

/** What the backend sends back after the lifter saves their sets (Go: models.LogSetsResponse). */
export interface LogSetsResult {
  exercise: Exercise
  /** New best lifts (squat, bench or deadlift) from these sets. Usually empty. */
  newPRs: PersonalRecord[]
}

/**
 * Saves the sets the lifter did for an exercise (lifter only). If a set beats
 * their best squat, bench or deadlift, the backend raises it and says so in newPRs.
 */
export function logSets(exerciseId: string, unit: Units, sets: SetLog[]): Promise<LogSetsResult> {
  return apiFetch<LogSetsResult>(`${exercisePath(exerciseId, '/api/v1/trainee')}/log`, {
    method: 'PUT',
    body: JSON.stringify({ unit, sets }),
  })
}
