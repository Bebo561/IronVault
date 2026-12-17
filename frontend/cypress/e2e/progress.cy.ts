import { emptyProgress, lifter, loggedDayDetail, progress } from '../support/data'
import { mockLifterHome, mockTrainingPages } from '../support/mocks'

const PROGRESS_API = `/api/v1/users/${lifter.uid}/progress`

/** The lifter's progress page: best lifts and three charts. */
describe('Progress page', () => {
  beforeEach(() => {
    cy.signInAs(lifter)
  })

  it('opens from the home page and shows best lifts and charts', () => {
    mockLifterHome()
    cy.mockApi('GET', PROGRESS_API, progress).as('progress')

    cy.visit('/')
    cy.contains('a', 'View progress').click()

    cy.location('pathname').should('eq', '/progress')
    cy.wait('@progress')
    cy.contains('h2', 'Your progress')

    // Best lifts: the heaviest of the profile and the training log.
    cy.get('[aria-label="Best squat"]').should('contain', '150 kg').and('contain', '150 kg × 5 on')
    cy.get('[aria-label="Best squat"]').should('contain', 'Best e1RM: 175 kg')
    cy.get('[aria-label="Best deadlift"]').should('contain', '—').and('contain', 'Not logged yet')

    // Each chart is drawn (Recharts makes an <svg>).
    for (const chart of ['Estimated 1RM', 'Weekly volume', 'Planned vs done']) {
      cy.get(`section[aria-label="${chart}"]`).find('svg.recharts-surface').should('be.visible')
    }
  })

  it('switches the e1RM chart to another lift', () => {
    cy.mockApi('GET', PROGRESS_API, progress)
    cy.visit('/progress')

    // Squat has 2 points, bench has 3.
    cy.get('section[aria-label="Estimated 1RM"]').within(() => {
      cy.get('select').should('have.value', 'Squat')
      cy.get('.recharts-line-dot').should('have.length', 2)
      cy.get('select').select('Bench')
      cy.get('.recharts-line-dot').should('have.length', 3)
    })
  })

  it('links a best lift to the day it was lifted', () => {
    cy.mockApi('GET', PROGRESS_API, progress)
    mockTrainingPages(loggedDayDetail)
    cy.visit('/progress')

    cy.get('[aria-label="Best squat"]').find('a').click()

    cy.location('pathname').should('eq', '/blocks/b1/weeks/2/days/3')
    cy.contains('h2', 'Week 2 · Day 3')
  })

  it('explains the empty page before anything is logged', () => {
    cy.mockApi('GET', PROGRESS_API, emptyProgress)
    cy.visit('/progress')

    cy.contains('No logged sets yet.')
    cy.get('.chart-section').should('not.exist')
    cy.get('[aria-label="Best squat"]').should('contain', '140 kg') // from the profile
  })
})
