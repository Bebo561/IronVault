import { FAKE_AUTH_KEY } from '../support/commands'
import { lifter } from '../support/data'

describe('Profile page', () => {
  beforeEach(() => {
    cy.signInAs(lifter)
    cy.visit('/profile')
  })

  it('saves changes to the profile', () => {
    cy.mockApi('PUT', '/api/v1/users/me', { ...lifter, displayName: 'Ada L.', bio: 'Squats daily' }).as('save')

    cy.contains('label', 'Screen name').find('input').clear().type('Ada L.')
    cy.contains('label', 'Bio').find('textarea').type('Squats daily')
    cy.contains('button', 'Save profile').click()

    cy.wait('@save').its('request.body').should('include', { displayName: 'Ada L.', bio: 'Squats daily' })
    cy.contains('Profile saved.')
  })

  it('deletes the account only after the email is typed', () => {
    cy.mockApi('DELETE', '/api/v1/users/me', undefined, 204).as('delete')

    cy.contains('button', 'Delete my account…').click()
    cy.contains('button', 'Delete forever').should('be.disabled')

    cy.contains('label', 'Type your email').find('input').type('someone@else.com')
    cy.contains('button', 'Delete forever').should('be.disabled')

    cy.contains('label', 'Type your email').find('input').clear().type(lifter.email)
    cy.contains('button', 'Delete forever').should('be.enabled').click()

    cy.wait('@delete')
    // Signed out and back on the sign-in page.
    cy.location('pathname').should('eq', '/login')
    cy.window().its('localStorage').invoke('getItem', FAKE_AUTH_KEY).should('be.null')
  })
})
