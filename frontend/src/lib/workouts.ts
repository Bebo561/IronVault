import { apiFetch } from './api'

export type WorkoutStatus = 'upcoming' | 'active' | 'completed'

/** Matches the Go `models.WorkoutBlock` struct in backend/internal/models/workout_block.go. */
export interface WorkoutBlock {
  id: string
  traineeId: string
  coachId: string
  title: string
  description: string
  weeks: number
  /** ISO date string, e.g. "2027-01-04T00:00:00Z" */
  startDate: string
  createdAt: string
  /** Worked out by the backend from the dates. */
  status: WorkoutStatus
}

/** Lists the signed-in trainee's workout blocks, newest first. */
export function listMyWorkoutBlocks(): Promise<WorkoutBlock[]> {
  return apiFetch<WorkoutBlock[]>('/api/v1/trainee/workout-blocks')
}
