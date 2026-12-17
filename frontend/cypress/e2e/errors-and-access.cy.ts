import { FAKE_AUTH_KEY } from '../support/commands'
import { coach, dayDetail, lifter } from '../support/data'
import { mockLifterHome, mockTrainingPages } from '../support/mocks'

describe('Who can see what', () => {
  it("sends a lifter away from a coach's pages", () => {
    cy.signInAs(lifter)
    mockLifterHome()

    cy.visit('/trainees/someone')

    cy.location('pathname').should('eq', '/')
    cy.contains('h2', 'Welcome back, Ada')
  })

  it('sends unknown addresses to the home page', () => {
    cy.signInAs(coach)
    cy.mockApi('GET', '/api/v1/coach/trainees', [])

    cy.visit('/no-such-page')

    cy.location('pathname').should('eq', '/')
    cy.contains('h2', 'Welcome back, Coach Carter')
  })
})

describe('When something goes wrong', () => {
  it("lets the user sign out when their profile won't load", () => {
    cy.signInAs(lifter)
    cy.mockApi('GET', '/api/v1/users/me', { message: 'database unavailable' }, 500)

    cy.visit('/')

    cy.contains('Could not load your profile: database unavailable')
    cy.contains('button', 'Sign out').click()
    cy.location('pathname').should('eq', '/login')
    cy.window().its('localStorage').invoke('getItem', FAKE_AUTH_KEY).should('be.null')
  })

  it("shows an error when the coach's lifters won't load", () => {
    cy.signInAs(coach)
    cy.mockApi('GET', '/api/v1/coach/trainees', { message: 'database unavailable' }, 500)

    cy.visit('/')

    cy.contains('Could not load your lifters: database unavailable')
  })

  it("keeps the lifter's sets when saving them fails", () => {
    cy.signInAs(lifter)
    mockTrainingPages()
    cy.mockApi('PUT', '/api/v1/trainee/exercises/e1/log', { message: 'could not save, try again' }, 500)

    cy.visit('/blocks/b1/weeks/2/days/3')
    cy.get('input[aria-label="Set 1 done"]').check()
    cy.contains('button', 'Save sets').click()

    cy.get('[role=alert]').should('have.text', 'could not save, try again')
    cy.get('.pr-badge').should('not.exist')
    cy.get('input[aria-label="Set 1 done"]').should('be.checked')
  })
})

describe('More sign-in and coach paths', () => {
  it("declines a coach's request", () => {
    cy.signInAs(lifter)
    mockLifterHome({ request: { uid: coach.uid, displayName: coach.displayName } })
    cy.mockApi('DELETE', '/api/v1/trainee/coach-request', undefined, 204).as('decline')

    cy.visit('/')
    cy.contains('button', 'Decline').click()

    cy.wait('@decline')
    cy.contains('wants to add you').should('not.exist')
    cy.contains("You don't have a coach yet")
  })

  it('signs in with Google and asks a new user to pick a role', () => {
    const googleUser = {
      uid: 'google-1',
      email: 'google.lifter@example.com',
      displayName: 'Google Lifter',
      role: '' as const,
      createdAt: '2026-12-17T00:00:00Z',
    }
    cy.mockApi('POST', '/api/v1/users', googleUser).as('createProfile')
    cy.mockApi('GET', '/api/v1/users/me', googleUser)

    cy.visit('/login')
    cy.contains('button', 'Continue with Google').click()

    cy.wait('@createProfile').its('request.body').should('deep.equal', { displayName: 'Google Lifter' })
    cy.location('pathname').should('eq', '/choose-role')
    cy.contains('h2', 'Welcome, Google Lifter!')
  })
})

describe('On a phone', () => {
  beforeEach(() => {
    cy.viewport('iphone-x')
    cy.signInAs(lifter)
  })

  it('can log a set', () => {
    mockTrainingPages(dayDetail)
    cy.visit('/blocks/b1/weeks/2/days/3')

    // Every set field is on screen and can be used.
    for (const field of ['weight', 'reps', 'RPE', 'done']) {
      cy.get(`input[aria-label="Set 1 ${field}"]`).should('be.visible')
    }
    cy.get('input[aria-label="Set 1 done"]').check()
    cy.contains('button', 'Save sets').should('be.visible')

    // Nothing sticks out sideways.
    cy.document().then((doc) => {
      expect(doc.documentElement.scrollWidth).to.be.at.most(doc.documentElement.clientWidth)
    })
  })
})
