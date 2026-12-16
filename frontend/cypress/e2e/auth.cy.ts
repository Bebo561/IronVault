import { FAKE_AUTH_KEY } from '../support/commands'
import { lifter, newUser } from '../support/data'
import { mockLifterHome } from '../support/mocks'

describe('Signing in and up', () => {
  it('sends signed-out visitors to the sign-in page', () => {
    cy.visit('/')
    cy.location('pathname').should('eq', '/login')
    cy.contains('h2', 'Sign in')
  })

  it('signs a lifter in and shows their home page', () => {
    cy.mockApi('GET', '/api/v1/users/me', lifter)
    mockLifterHome()

    cy.visit('/login')
    cy.contains('label', 'Email').find('input').type(lifter.email)
    cy.contains('label', 'Password').find('input').type('secret123')
    cy.contains('button', 'Sign in').click()

    cy.location('pathname').should('eq', '/')
    cy.contains('h2', 'Welcome back, Ada')
    cy.contains("You don't have a coach yet")
  })

  it('shows an error for a wrong password', () => {
    cy.visit('/login')
    cy.contains('label', 'Email').find('input').type(lifter.email)
    // The fake sign-in rejects this password (see FakeAuthProvider).
    cy.contains('label', 'Password').find('input').type('wrong-password')
    cy.contains('button', 'Sign in').click()

    cy.get('[role=alert]').should('have.text', 'Incorrect email or password.')
    cy.location('pathname').should('eq', '/login')
  })

  it('sends a password reset link', () => {
    cy.visit('/login')
    cy.contains('a', 'Forgot password?').click()

    cy.location('pathname').should('eq', '/forgot-password')
    cy.contains('label', 'Email').find('input').type(lifter.email)
    cy.contains('button', 'Send reset link').click()

    cy.get('[role=status]').should('contain', `If an account exists for ${lifter.email}`)
  })

  it('signs up a new user, who picks a role and is asked to verify their email', () => {
    cy.mockApi('POST', '/api/v1/users', newUser).as('createProfile')
    cy.mockApi('GET', '/api/v1/users/me', newUser)
    cy.mockApi('PUT', '/api/v1/users/me/role', { ...newUser, role: 'trainee' }).as('setRole')
    mockLifterHome()

    cy.visit('/signup')
    cy.contains('label', 'Display name').find('input').type('Newbie')
    cy.contains('label', 'Email').find('input').type(newUser.email)
    cy.contains('label', /^Password/).find('input').type('secret123')
    cy.contains('label', 'Confirm password').find('input').type('secret123')
    cy.contains('button', 'Sign up').click()

    // The profile is saved in the backend with their name.
    cy.wait('@createProfile').its('request.body').should('deep.equal', { displayName: 'Newbie' })

    // First time in: pick coach or lifter.
    cy.location('pathname').should('eq', '/choose-role')
    cy.contains('h2', 'Welcome, Newbie!')
    cy.contains('button', "I'm a Trainee").click()
    cy.contains('button', 'Continue').click()
    cy.wait('@setRole').its('request.body').should('deep.equal', { role: 'trainee' })

    cy.location('pathname').should('eq', '/')
    cy.contains('h2', 'Welcome back, Newbie')

    // A new email address isn't verified yet, so the reminder shows.
    cy.contains('[role=region]', `Please verify your email (${newUser.email})`)

    // Pretend they clicked the link in the email, then press "I've verified".
    cy.window().then((win) => {
      const saved = JSON.parse(win.localStorage.getItem(FAKE_AUTH_KEY) ?? '{}')
      win.localStorage.setItem(FAKE_AUTH_KEY, JSON.stringify({ ...saved, emailVerified: true }))
    })
    cy.contains('button', "I've verified").click()
    cy.contains('Please verify your email').should('not.exist')
  })
})
