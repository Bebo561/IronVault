import { coach, lifter, testBlock } from '../support/data'
import { mockCoachHome } from '../support/mocks'

describe('Coach home page', () => {
  beforeEach(() => {
    cy.signInAs(coach)
    mockCoachHome()
    cy.visit('/')
  })

  it("lists the coach's lifters and opens one", () => {
    cy.mockApi('GET', `/api/v1/coach/trainees/${lifter.uid}`, { trainee: lifter, blocks: [testBlock] })

    cy.contains('h2', 'Welcome back, Coach Carter')
    cy.contains('.lifter-tile', 'Ada').should('contain', lifter.email).click()

    cy.location('pathname').should('eq', `/trainees/${lifter.uid}`)
    cy.contains('h2', 'Ada')
    cy.contains('Strength Block')
  })

  it('sends a request to add a lifter by email', () => {
    const message = "If that email belongs to a lifter, they'll see your request on their home page."
    cy.mockApi('POST', '/api/v1/coach/trainees', { message }, 202).as('addLifter')

    cy.get('input[aria-label="Lifter email"]').type('bob@example.com')
    cy.contains('button', 'Send request').click()

    cy.wait('@addLifter').its('request.body').should('deep.equal', { email: 'bob@example.com' })
    cy.get('[role=status]').should('have.text', message)
    cy.get('input[aria-label="Lifter email"]').should('have.value', '')
  })

  it('makes an invite link and copies it', () => {
    cy.mockApi('POST', '/api/v1/coach/invites', {
      code: 'abc123',
      coachId: coach.uid,
      createdAt: '2027-01-01T00:00:00Z',
      expiresAt: '2027-01-08T00:00:00Z',
    }).as('createInvite')

    cy.contains('button', 'Create invite link').click()
    cy.wait('@createInvite')

    const link = `${Cypress.config('baseUrl')}/invite/abc123`
    cy.get('input[aria-label="Invite link"]').should('have.value', link)

    // Headless browsers may block the real clipboard, so watch the call instead.
    cy.window().then((win) => {
      cy.stub(win.navigator.clipboard, 'writeText').as('copy').resolves()
    })
    cy.contains('button', 'Copy link').click()
    cy.get('@copy').should('have.been.calledOnceWith', link)
    cy.contains('button', 'Copied!')
  })

  it('makes another invite link', () => {
    // A new code each time.
    const codes = ['abc123', 'def456']
    cy.intercept({ method: 'POST', pathname: '/api/v1/coach/invites' }, (req) => {
      req.reply({
        code: codes.shift(),
        coachId: coach.uid,
        createdAt: '2027-01-01T00:00:00Z',
        expiresAt: '2027-01-08T00:00:00Z',
      })
    })

    cy.contains('button', 'Create invite link').click()
    cy.get('input[aria-label="Invite link"]').invoke('val').should('match', /\/invite\/abc123$/)

    cy.contains('button', 'Make another').click()
    cy.get('input[aria-label="Invite link"]').invoke('val').should('match', /\/invite\/def456$/)
  })

  it("shows the backend's message when a lifter can't be added", () => {
    cy.mockApi('POST', '/api/v1/coach/trainees', { message: 'Ada is already one of your lifters.' }, 409)

    cy.get('input[aria-label="Lifter email"]').type(lifter.email)
    cy.contains('button', 'Send request').click()

    cy.get('[role=alert]').should('have.text', 'Ada is already one of your lifters.')
    // The email stays so it can be fixed.
    cy.get('input[aria-label="Lifter email"]').should('have.value', lifter.email)
  })

  it("shows an error when an invite link can't be made", () => {
    cy.mockApi('POST', '/api/v1/coach/invites', { message: 'too many invites, try later' }, 429)

    cy.contains('button', 'Create invite link').click()

    cy.get('[role=alert]').should('have.text', 'too many invites, try later')
    cy.contains('button', 'Create invite link').should('be.enabled')
  })
})
