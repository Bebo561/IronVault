/**
 * Test data for the Cypress tests: the people and training they see.
 * The block and exercise builders are shared with the Vitest tests.
 */
import type { Progress } from '../../src/lib/progress'
import type { UserProfile } from '../../src/lib/users'
import type { BlockDetail, DayDetail, WeekDetail } from '../../src/lib/workouts'
import { makeComment, makeExercise, makeVideo, testBlock, testTrainee } from '../../src/test/trainingFixtures'

export { makeComment, makeExercise, makeVideo, testBlock }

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

/**
 * The same day as the coach sees it after Ada trained: squats with two sets
 * logged, bench not started, one video with a comment from the coach, and
 * Ada's "how it felt" note.
 */
export const loggedDayDetail: DayDetail = {
  ...dayDetail,
  exercises: [
    makeExercise({
      logged: [
        { set: 1, weight: 140, reps: 5, rpe: 8, done: true },
        { set: 2, weight: 140, reps: 4, rpe: 0, done: false },
      ],
      loggedUnit: 'kg',
    }),
    makeExercise({ id: 'e2', order: 2, name: 'Bench', sets: 4, reps: 6, load: 90, targetRpe: 0 }),
  ],
  videos: [makeVideo()],
  summary: 'Felt strong, slept well.',
  comments: [makeComment({ authorId: coach.uid })],
}

/** Ada's progress page: two lifts logged over two weeks. */
export const progress: Progress = {
  trainee: testTrainee,
  units: 'kg',
  lifts: [
    {
      name: 'Squat',
      points: [
        { date: '2027-01-06T00:00:00Z', e1rm: 163.3, weight: 140, reps: 5, blockId: 'b1', week: 1, day: 3 },
        { date: '2027-01-13T00:00:00Z', e1rm: 175, weight: 150, reps: 5, blockId: 'b1', week: 2, day: 3 },
      ],
    },
    {
      name: 'Bench',
      points: [
        { date: '2027-01-05T00:00:00Z', e1rm: 108, weight: 90, reps: 6, blockId: 'b1', week: 1, day: 2 },
        { date: '2027-01-12T00:00:00Z', e1rm: 110, weight: 92.5, reps: 6, blockId: 'b1', week: 2, day: 2 },
        { date: '2027-01-19T00:00:00Z', e1rm: 114, weight: 95, reps: 6, blockId: 'b1', week: 3, day: 2 },
      ],
    },
  ],
  bests: [
    {
      lift: 'squat',
      profile: 140,
      heaviest: 150,
      heaviestReps: 5,
      heaviestDate: '2027-01-13T00:00:00Z',
      blockId: 'b1',
      week: 2,
      day: 3,
      bestE1rm: 175,
    },
    {
      lift: 'bench',
      profile: 0,
      heaviest: 95,
      heaviestReps: 6,
      heaviestDate: '2027-01-19T00:00:00Z',
      blockId: 'b1',
      week: 3,
      day: 2,
      bestE1rm: 114,
    },
    { lift: 'deadlift', profile: 0, heaviest: 0, heaviestReps: 0, heaviestDate: '', blockId: '', week: 0, day: 0, bestE1rm: 0 },
  ],
  weeklyVolume: [
    { weekStart: '2027-01-04T00:00:00Z', volume: 6300 },
    { weekStart: '2027-01-11T00:00:00Z', volume: 7020 },
  ],
  plannedVsDone: [
    { blockId: 'b1', blockTitle: testBlock.title, week: 1, planned: 4, done: 4 },
    { blockId: 'b1', blockTitle: testBlock.title, week: 2, planned: 4, done: 1 },
  ],
}

/** The progress page of a lifter who hasn't logged anything yet. */
export const emptyProgress: Progress = {
  ...progress,
  lifts: [],
  bests: progress.bests.map((b) => ({ ...b, heaviest: 0, heaviestReps: 0, heaviestDate: '', bestE1rm: 0 })),
  weeklyVolume: [],
  plannedVsDone: [],
}

/** Coach Carter with the coach-only profile fields filled in. */
export const coachWithDetails: UserProfile = {
  ...coach,
  bio: 'Powerlifting coach for 10 years.',
  location: 'Austin, TX',
  certifications: 'NSCA-CSCS, USAPL Club Coach',
}

/** Ada with body stats and best lifts filled in (bench left blank). */
export const lifterWithStats: UserProfile = {
  ...lifter,
  bio: 'Training for my first meet.',
  height: 180,
  bodyWeight: 100,
  weightClass: '100 kg',
  bestSquat: 140,
  bestDeadlift: 180,
}
