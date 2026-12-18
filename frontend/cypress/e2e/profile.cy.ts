import { FAKE_AUTH_KEY } from '../support/commands'
import { coachWithDetails, lifter, lifterWithStats } from '../support/data'
import { mockStorage, storageUrl } from '../support/storage'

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

describe("Profile page: a lifter's stats", () => {
  beforeEach(() => {
    cy.signInAs(lifterWithStats)
    cy.visit('/profile')
    cy.get('input[aria-label="Body weight"]').should('have.value', '100')
  })

  it('converts the numbers when switching kg to lb, and saves them in lb', () => {
    cy.mockApi('PUT', '/api/v1/users/me', { ...lifterWithStats, units: 'lb' }).as('save')

    cy.get('[role=group][aria-label="Units"]').contains('button', 'lb').click()

    cy.get('[role=group][aria-label="Units"]').contains('button', 'lb').should('have.attr', 'aria-pressed', 'true')
    cy.get('input[aria-label="Height"]').should('have.value', '70.9') // 180 cm in inches
    cy.get('input[aria-label="Body weight"]').should('have.value', '220.5')
    cy.get('input[aria-label="Squat"]').should('have.value', '308.6')
    cy.get('input[aria-label="Bench"]').should('have.value', '') // still blank
    cy.get('input[aria-label="Deadlift"]').should('have.value', '396.8')

    cy.contains('button', 'Save profile').click()

    cy.wait('@save')
      .its('request.body')
      .should('include', {
        units: 'lb',
        height: 70.9,
        bodyWeight: 220.5,
        bestSquat: 308.6,
        bestBench: 0,
        bestDeadlift: 396.8,
      })
    cy.contains('Profile saved.')
  })

  it("won't save a negative number", () => {
    cy.mockApi('PUT', '/api/v1/users/me', lifterWithStats).as('save')

    cy.get('input[aria-label="Squat"]').clear().type('-5')
    cy.contains('button', 'Save profile').click()

    // The browser stops the form (the field has min="0") and points at the field.
    cy.get('input[aria-label="Squat"]').then(($input) => {
      const input = $input[0] as HTMLInputElement
      expect(input.validity.rangeUnderflow).to.equal(true)
    })
    cy.contains('Profile saved.').should('not.exist')
    cy.get('@save.all').should('have.length', 0)
  })
})

describe("Profile page: a coach's details", () => {
  it('has location and certifications instead of body stats', () => {
    cy.signInAs(coachWithDetails)
    cy.mockApi('PUT', '/api/v1/users/me', { ...coachWithDetails, location: 'Online' }).as('save')
    cy.visit('/profile')

    cy.contains('legend', 'Body stats').should('not.exist')
    cy.contains('label', 'Certifications').find('textarea').should('have.value', 'NSCA-CSCS, USAPL Club Coach')
    cy.contains('label', 'Location').find('input').should('have.value', 'Austin, TX').clear().type('Online')
    cy.contains('button', 'Save profile').click()

    cy.wait('@save')
      .its('request.body')
      .should('include', { location: 'Online', certifications: 'NSCA-CSCS, USAPL Club Coach' })
  })
})

describe('Profile page: photo', () => {
  it('removes the photo', () => {
    mockStorage() // so the current photo can load
    cy.signInAs({ ...lifter, photoUrl: storageUrl('profile-photos/user-123') })
    cy.mockApi('PUT', '/api/v1/users/me', lifter).as('save')
    cy.visit('/profile')

    cy.contains('button', 'Remove photo').click()

    cy.wait('@save').its('request.body.photoUrl').should('eq', '')
    cy.contains('[role=status]', 'Photo removed.')
    cy.contains('button', 'Remove photo').should('not.exist')
  })
})
