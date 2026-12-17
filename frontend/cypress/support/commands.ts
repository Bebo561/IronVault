/**
 * Our own Cypress commands, used like cy.signInAs(lifter).
 */
import type { UserProfile } from '../../src/lib/users'

/** Must match STORAGE_KEY in src/contexts/FakeAuthProvider.tsx. */
export const FAKE_AUTH_KEY = 'ironvault-e2e-auth'

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Cypress {
    interface Chainable {
      /**
       * Signs this person in (with the fake sign-in) before the page loads,
       * and answers GET /api/v1/users/me with their profile (alias "@me").
       * Pass emailVerified: false to see the "verify your email" banner.
       */
      signInAs(profile: UserProfile, options?: { emailVerified?: boolean }): Chainable<null>

      /**
       * Answers one API call with `body`. Use .as('name') on it to wait for
       * the call or check what the app sent, e.g.
       *   cy.mockApi('POST', '/api/v1/coach/invites', invite).as('createInvite')
       *   cy.wait('@createInvite').its('request.body').should(...)
       */
      mockApi(method: Method, path: string, body?: unknown, statusCode?: number): Chainable<null>

      /**
       * Answers every window.confirm() on the page with `answer` (OK = true,
       * Cancel = false). Check the question with cy.get('@confirm').
       * Call it after cy.visit, since each page load gets a new window.
       */
      confirmDialogs(answer?: boolean): Chainable<null>

      /** Fills in and sends the sign-up form (the page must already be open). */
      fillSignup(displayName: string, email: string, password?: string): Chainable<null>
    }
  }
}

Cypress.Commands.add('signInAs', (profile: UserProfile, options: { emailVerified?: boolean } = {}) => {
  // The tests run on the same site as the app, so they share localStorage.
  localStorage.setItem(
    FAKE_AUTH_KEY,
    JSON.stringify({
      uid: profile.uid,
      email: profile.email,
      displayName: profile.displayName,
      emailVerified: options.emailVerified ?? true,
    }),
  )
  cy.mockApi('GET', '/api/v1/users/me', profile).as('me')
})

Cypress.Commands.add('mockApi', (method: Method, path: string, body?: unknown, statusCode = 200) => {
  // An empty response (like a real 204) when there's no body.
  return cy.intercept({ method, pathname: path }, body === undefined ? { statusCode } : { statusCode, body })
})

Cypress.Commands.add('confirmDialogs', (answer = true) => {
  cy.window().then((win) => {
    cy.stub(win, 'confirm').as('confirm').returns(answer)
  })
})

Cypress.Commands.add('fillSignup', (displayName: string, email: string, password = 'secret123') => {
  cy.contains('label', 'Display name').find('input').type(displayName)
  cy.contains('label', 'Email').find('input').type(email)
  cy.contains('label', /^Password/).find('input').type(password)
  cy.contains('label', 'Confirm password').find('input').type(password)
  cy.contains('button', 'Sign up').click()
})
