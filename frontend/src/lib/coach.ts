import { apiFetch } from './api'
import type { UserProfile } from './users'
import type { WorkoutBlock } from './workouts'

/** A lifter's page for their coach (Go: models.TraineeOverview). */
export interface TraineeOverview {
  trainee: UserProfile
  blocks: WorkoutBlock[]
}

/** What a coach fills in to create or edit a block (Go: models.BlockRequest). */
export interface BlockForm {
  title: string
  description: string
  /** A date like "2027-01-04". */
  startDate: string
  weeks: number
  daysPerWeek: number
}

/** Loads one of the coach's lifters and their workout blocks. */
export function getTraineeOverview(traineeId: string): Promise<TraineeOverview> {
  return apiFetch<TraineeOverview>(`/api/v1/coach/trainees/${encodeURIComponent(traineeId)}`)
}

/** Creates a workout block for a lifter. */
export function createBlock(traineeId: string, form: BlockForm): Promise<WorkoutBlock> {
  return apiFetch<WorkoutBlock>(`/api/v1/coach/trainees/${encodeURIComponent(traineeId)}/workout-blocks`, {
    method: 'POST',
    body: JSON.stringify(form),
  })
}

/** Changes a workout block. */
export function updateBlock(blockId: string, form: BlockForm): Promise<WorkoutBlock> {
  return apiFetch<WorkoutBlock>(`/api/v1/coach/workout-blocks/${encodeURIComponent(blockId)}`, {
    method: 'PUT',
    body: JSON.stringify(form),
  })
}

/** Deletes a workout block and everything in it (videos, notes and comments). */
export function deleteBlock(blockId: string): Promise<void> {
  return apiFetch<void>(`/api/v1/coach/workout-blocks/${encodeURIComponent(blockId)}`, { method: 'DELETE' })
}
