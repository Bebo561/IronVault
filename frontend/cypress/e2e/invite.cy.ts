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
    cy.contains('label', 'Display name').find('input').type('Newbie')
    cy.contains('label', 'Email').find('input').type(newUser.email)
    cy.contains('label', /^Password/).find('input').type('secret123')
    cy.contains('label', 'Confirm password').find('input').type('secret123')
    cy.contains('button', 'Sign up').click()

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
})
