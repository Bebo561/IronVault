/**
 * Answers the API calls a whole page makes, so each test only sets up
 * what it's actually about.
 */
import type { UserProfile } from '../../src/lib/users'
import type { DayDetail, UserSummary, WorkoutBlock } from '../../src/lib/workouts'
import { blockDetail, coach, dayDetail, lifter, weekDetail } from './data'

/** "Not found": what the backend says when there's no coach or request. */
const notFound = { message: 'not found' }

/** The lifter's home page: their coach (or a coach's request) and blocks. */
export function mockLifterHome({
  myCoach = null,
  request = null,
  blocks = [],
}: { myCoach?: UserProfile | null; request?: UserSummary | null; blocks?: WorkoutBlock[] } = {}) {
  if (myCoach) cy.mockApi('GET', '/api/v1/trainee/coach', myCoach)
  else cy.mockApi('GET', '/api/v1/trainee/coach', notFound, 404)

  if (request) cy.mockApi('GET', '/api/v1/trainee/coach-request', request)
  else cy.mockApi('GET', '/api/v1/trainee/coach-request', notFound, 404)

  cy.mockApi('GET', '/api/v1/trainee/workout-blocks', blocks)
}

/** The coach's home page: their lifters (Ada by default). */
export function mockCoachHome(lifters: UserProfile[] = [lifter]) {
  cy.mockApi('GET', '/api/v1/coach/trainees', lifters)
}

/** Coach Carter's invite link "abc", as anyone opening it sees it. */
export function mockInvite(status: 'valid' | 'expired' | 'used' = 'valid') {
  cy.mockApi('GET', '/api/v1/invites/abc', {
    coach: { uid: coach.uid, displayName: coach.displayName },
    status,
    expiresAt: '2027-01-08T00:00:00Z',
  })
}

/**
 * The block, week 2 and week 2 / day 3 pages of testBlock ("b1").
 * Pass a different day to show logged sets, videos or comments.
 */
export function mockTrainingPages(day: DayDetail = dayDetail) {
  cy.mockApi('GET', '/api/v1/workout-blocks/b1', blockDetail)
  cy.mockApi('GET', '/api/v1/workout-blocks/b1/weeks/2', weekDetail)
  cy.mockApi('GET', '/api/v1/workout-blocks/b1/weeks/2/days/3', day)
}
