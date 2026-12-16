/**
 * Test data for the Cypress tests: the people and training they see.
 * The block and exercise builders are shared with the Vitest tests.
 */
import type { UserProfile } from '../../src/lib/users'
import type { BlockDetail, DayDetail, WeekDetail } from '../../src/lib/workouts'
import { makeExercise, testBlock, testTrainee } from '../../src/test/trainingFixtures'

export { makeExercise, testBlock }

/** A coach with one lifter (Ada). */
export const coach: UserProfile = {
  uid: 'coach-1',
  email: 'coach@example.com',
  displayName: 'Coach Carter',
  role: 'coach',
  createdAt: '2026-12-01T00:00:00Z',
}

/** A lifter. The test block (testBlock) is hers. */
export const lifter: UserProfile = {
  uid: testTrainee.uid,
  email: 'ada@example.com',
  displayName: testTrainee.displayName,
  role: 'trainee',
  units: 'kg',
  bestSquat: 140,
  createdAt: '2026-12-01T00:00:00Z',
}

/** Someone who just signed up and hasn't picked coach or lifter yet. */
export const newUser: UserProfile = {
  uid: 'new-1',
  email: 'new@example.com',
  displayName: 'Newbie',
  role: '',
  createdAt: '2026-12-16T00:00:00Z',
}

/** The block page for testBlock: 3 weeks, the 2nd is this week. */
export const blockDetail: BlockDetail = {
  block: testBlock,
  trainee: testTrainee,
  weeks: [1, 2, 3].map((week) => ({
    week,
    startDate: `2027-01-${String(4 + (week - 1) * 7).padStart(2, '0')}T00:00:00Z`,
    endDate: `2027-01-${String(10 + (week - 1) * 7).padStart(2, '0')}T00:00:00Z`,
    videoCount: 0,
    daysLogged: 0,
    exercisesPlanned: 4,
    exercisesDone: 0,
    isCurrent: week === 2,
  })),
}

/** Week 2 of testBlock: 4 training days. */
export const weekDetail: WeekDetail = {
  block: testBlock,
  trainee: testTrainee,
  week: 2,
  startDate: '2027-01-11T00:00:00Z',
  endDate: '2027-01-17T00:00:00Z',
  days: [1, 2, 3, 4].map((day) => ({
    day,
    videoCount: 0,
    hasSummary: false,
    exercisesPlanned: 1,
    exercisesDone: 0,
  })),
}

/** Week 2, day 3: one exercise, squats 3×5 at 140 kg. */
export const dayDetail: DayDetail = {
  block: testBlock,
  trainee: testTrainee,
  week: 2,
  day: 3,
  exercises: [makeExercise()],
  videos: [],
  summary: '',
  comments: [],
}
