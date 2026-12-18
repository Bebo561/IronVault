import { coach, dayDetail, lifter, makeExercise, testBlock } from '../support/data'
import { mockLifterHome, mockTrainingPages } from '../support/mocks'

describe('Lifter', () => {
  beforeEach(() => {
    cy.signInAs(lifter)
  })

  it("accepts a coach's request", () => {
    mockLifterHome({ request: { uid: coach.uid, displayName: coach.displayName } })
    cy.mockApi('POST', '/api/v1/trainee/coach-request/accept', coach).as('accept')

    cy.visit('/')
    cy.contains('Coach Carter wants to add you as their lifter.')
    cy.contains('button', 'Accept').click()

    cy.wait('@accept')
    cy.contains('.coach-panel', 'Coach Carter').should('contain', coach.email)
    cy.contains('wants to add you').should('not.exist')
  })

  it('opens a training day, logs a set and sees a new PR', () => {
    mockLifterHome({ myCoach: coach, blocks: [testBlock] })
    mockTrainingPages()

    // Home → block → week → day, by clicking like a lifter would.
    cy.visit('/')
    cy.contains('.workout-tile', 'Strength Block').click()
    cy.location('pathname').should('eq', '/blocks/b1')
    cy.contains('a', 'Week 2').should('contain', 'This week').click()
    cy.location('pathname').should('eq', '/blocks/b1/weeks/2')
    cy.contains('a', 'Day 3').click()
    cy.location('pathname').should('eq', '/blocks/b1/weeks/2/days/3')
    cy.contains('h2', 'Week 2 · Day 3')

    // The coach planned 3×5 at 140 kg, so the rows start filled in.
    cy.contains('h4', 'Squat')
    cy.get('input[aria-label="Set 1 weight"]').should('have.value', '140')
    cy.get('input[aria-label="Set 1 reps"]').should('have.value', '5')

    // The lifter did 150 instead, which beats their best squat (140).
    const logged = [
      { set: 1, weight: 150, reps: 5, rpe: 9, done: true },
      { set: 2, weight: 140, reps: 5, rpe: 0, done: false },
      { set: 3, weight: 140, reps: 5, rpe: 0, done: false },
    ]
    cy.mockApi('PUT', '/api/v1/trainee/exercises/e1/log', {
      exercise: makeExercise({ logged, loggedUnit: 'kg' }),
      newPRs: [{ lift: 'squat', weight: 150, previous: 140, units: 'kg' }],
    }).as('logSets')

    cy.get('input[aria-label="Set 1 weight"]').clear().type('150')
    cy.get('input[aria-label="Set 1 RPE"]').type('9')
    cy.get('input[aria-label="Set 1 done"]').check()
    cy.contains('button', 'Save sets').click()

    cy.wait('@logSets').its('request.body').should('deep.equal', { unit: 'kg', sets: logged })
    cy.contains('[role=status]', 'Sets saved.')
    cy.contains('.pr-badge', 'New PR! Squat 150 kg').should('contain', '(was 140 kg)')
    cy.contains('1/3 sets')
  })

  it("says when the coach hasn't planned the day yet", () => {
    mockTrainingPages({ ...dayDetail, exercises: [] })
    cy.visit('/blocks/b1/weeks/2/days/3')

    cy.contains('Your coach hasn’t planned this day yet.')
    cy.contains('button', 'Save sets').should('not.exist')
  })

  it("won't save an RPE above 10", () => {
    mockTrainingPages()
    cy.mockApi('PUT', '/api/v1/trainee/exercises/e1/log', {}).as('logSets')
    cy.visit('/blocks/b1/weeks/2/days/3')

    cy.get('input[aria-label="Set 1 RPE"]').type('11')
    cy.contains('button', 'Save sets').click()

    cy.get('[role=alert]').should('have.text', 'Set 1: RPE must be between 5 and 10, in steps of 0.5.')
    cy.get('@logSets.all').should('have.length', 0)
  })

  it('logs a % of max exercise in the lifter\'s own units', () => {
    // Ada uses lb, and the coach wrote the load as 80% of her max.
    cy.signInAs({ ...lifter, units: 'lb' })
    mockTrainingPages({ ...dayDetail, exercises: [makeExercise({ load: 80, loadUnit: '%' })] })
    cy.mockApi('PUT', '/api/v1/trainee/exercises/e1/log', {
      exercise: makeExercise({ load: 80, loadUnit: '%' }),
      newPRs: [],
    }).as('logSets')
    cy.visit('/blocks/b1/weeks/2/days/3')

    // No weight to start from (it's a percentage), and weights are in lb.
    cy.contains('.set-header', 'Weight (lb)')
    cy.get('input[aria-label="Set 1 weight"]').should('have.value', '')

    cy.get('input[aria-label="Set 1 weight"]').type('250')
    cy.get('input[aria-label="Set 1 done"]').check()
    cy.contains('button', 'Save sets').click()

    cy.wait('@logSets').its('request.body').should((body) => {
      expect(body.unit).to.equal('lb')
      expect(body.sets[0]).to.deep.equal({ set: 1, weight: 250, reps: 5, rpe: 0, done: true })
    })
  })
})
