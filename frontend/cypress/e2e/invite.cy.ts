import { coach, lifter, newUser } from '../support/data'
import { mockInvite, mockLifterHome } from '../support/mocks'

describe('Invite links', () => {
  it('lets a new lifter sign up from the link and join the coach', () => {
    mockInvite()
    cy.visit('/invite/abc')
    cy.contains('Coach Carter invited you to train with them on IronVault.')

    // Sign up remembers to come back to the invite afterwards.
    cy.contains('a', 'Sign up').should('have.attr', 'href', '/signup?next=%2Finvite%2Fabc').click()

    cy.mockApi('POST', '/api/v1/users', newUser)
    cy.fillSignup('Newbie', newUser.email)

    // Back on the invite, now signed in.
    cy.location('pathname').should('eq', '/invite/abc')
    cy.contains(`Signed in as ${newUser.email}.`)

    // Joining makes them a lifter with Coach Carter as their coach. Set up
    // everything before clicking: the home page opens right after.
    const joined = { ...newUser, role: 'trainee' as const, coachId: coach.uid }
    cy.mockApi('POST', '/api/v1/invites/abc/accept', joined).as('accept')
    cy.mockApi('GET', '/api/v1/users/me', joined)
    mockLifterHome({ myCoach: coach })
    cy.contains('button', 'Join Coach Carter').click()

    cy.wait('@accept')
    cy.location('pathname').should('eq', '/')
    cy.contains('.coach-panel', 'Coach Carter')
  })

  it('lets a signed-in lifter join with one click', () => {
    cy.signInAs(lifter)
    mockInvite()
    cy.mockApi('POST', '/api/v1/invites/abc/accept', { ...lifter, coachId: coach.uid }).as('accept')
    mockLifterHome({ myCoach: coach })

    cy.visit('/invite/abc')
    cy.contains('a', 'Sign up').should('not.exist')
    cy.contains('button', 'Join Coach Carter').click()

    cy.wait('@accept')
    cy.location('pathname').should('eq', '/')
  })

  it('says when a link has expired', () => {
    mockInvite('expired')
    cy.visit('/invite/abc')
    cy.contains('This invite link has expired. Ask Coach Carter for a new one.')
    cy.contains('a', 'Sign up').should('not.exist')
  })

  it("says when a link doesn't exist", () => {
    cy.mockApi('GET', '/api/v1/invites/nope', { message: 'invite not found' }, 404)
    cy.visit('/invite/nope')
    cy.contains("This invite link isn't valid.")
  })

  it('says when a link was already used', () => {
    mockInvite('used')
    cy.visit('/invite/abc')
    cy.contains('This invite link has already been used. Ask Coach Carter for a new one.')
  })

  it("stays on the invite when joining fails", () => {
    cy.signInAs(lifter)
    mockInvite()
    cy.mockApi('POST', '/api/v1/invites/abc/accept', { message: 'You already have a coach.' }, 409)

    cy.visit('/invite/abc')
    cy.contains('button', 'Join Coach Carter').click()

    cy.get('[role=alert]').should('have.text', 'You already have a coach.')
    cy.location('pathname').should('eq', '/invite/abc')
    cy.contains('button', 'Join Coach Carter').should('be.enabled')
  })
})
