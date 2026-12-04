import type { WorkoutBlock, WorkoutVideo } from '../lib/workouts'

/** Test data shared by the block, week and day page tests. */
export const testBlock: WorkoutBlock = {
  id: 'b1',
  traineeId: 'user-123',
  coachId: 'c-1',
  title: 'Strength Block',
  description: 'Heavy triples',
  weeks: 3,
  daysPerWeek: 4,
  startDate: '2027-01-04T00:00:00Z',
  createdAt: '2026-12-01T00:00:00Z',
  status: 'active',
}

export function makeVideo(overrides: Partial<WorkoutVideo> = {}): WorkoutVideo {
  return {
    id: 'v1',
    blockId: 'b1',
    traineeId: 'user-123',
    week: 2,
    day: 3,
    title: 'Squat top set',
    note: 'Moved fast',
    videoUrl: 'https://firebasestorage.googleapis.com/v0/b/x/o/v1.mp4',
    storagePath: 'workout-videos/user-123/b1/1-squat.mp4',
    createdAt: '2027-01-12T10:00:00Z',
    ...overrides,
  }
}
