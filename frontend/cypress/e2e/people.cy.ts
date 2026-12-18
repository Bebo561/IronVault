import { coach, coachWithDetails, lifter, lifterWithStats, loggedDayDetail, testBlock } from '../support/data'
import { mockCoachHome, mockLifterHome, mockTrainingPages } from '../support/mocks'

/** A fact on a profile page, e.g. the "Height" row in "Body stats". */
function fact(section: string, label: string) {
  return cy.get(`section[aria-label="${section}"]`).contains('dt', label).next('dd')
}

describe("Other people's profiles", () => {
  it("lets a lifter see their coach's profile", () => {
    cy.signInAs(lifter)
    mockLifterHome({ myCoach: coachWithDetails })
    cy.mockApi('GET', `/api/v1/users/${coach.uid}`, coachWithDetails)

    cy.visit('/')
    cy.contains('.coach-panel', 'Coach Carter').should('contain', 'Austin, TX').click()

    cy.location('pathname').should('eq', `/users/${coach.uid}`)
    cy.contains('h2', 'Coach Carter')
    cy.get('.role-badge').should('have.text', 'Coach')
    cy.contains(coach.email)
    cy.get('.profile-bio').should('have.text', 'Powerlifting coach for 10 years.')
    fact('Coaching', 'Location').should('have.text', 'Austin, TX')
    fact('Coaching', 'Certifications').should('have.text', 'NSCA-CSCS, USAPL Club Coach')
    // Coaches don't have body stats.
    cy.get('section[aria-label="Body stats"]').should('not.exist')
  })

  it("lets a coach see a lifter's stats, leaving out blank ones", () => {
    cy.signInAs(coach)
    cy.mockApi('GET', `/api/v1/users/${lifter.uid}`, lifterWithStats)

    cy.visit(`/users/${lifter.uid}`)

    cy.contains('h2', 'Ada')
    cy.get('.role-badge').should('have.text', 'Trainee')
    fact('Body stats', 'Height').should('have.text', '180 cm')
    fact('Body stats', 'Body weight').should('have.text', '100 kg')
    fact('Body stats', 'Weight class').should('have.text', '100 kg')
    fact('Best lifts', 'Squat').should('have.text', '140 kg')
    fact('Best lifts', 'Deadlift').should('have.text', '180 kg')
    // Bench wasn't filled in.
    cy.get('section[aria-label="Best lifts"]').should('not.contain', 'Bench')
  })

  it("says so when the profile isn't one you can see", () => {
    cy.signInAs(lifter)
    cy.mockApi('GET', '/api/v1/users/stranger', { message: 'not found' }, 404)

    cy.visit('/users/stranger')

    cy.contains('Profile not found.')
  })
})

describe('Getting around', () => {
  it('uses the header to open the profile and go home', () => {
    cy.signInAs(lifter)
    mockLifterHome()
    cy.visit('/')

    cy.get('a[aria-label="Profile"]').click()
    cy.location('pathname').should('eq', '/profile')
    cy.contains('h3', 'Your profile')

    cy.get('.app-title').click()
    cy.location('pathname').should('eq', '/')
    cy.contains('h2', 'Welcome back, Ada')
  })

  it('follows the breadcrumbs from a day back to the home page', () => {
    cy.signInAs(coach)
    mockTrainingPages(loggedDayDetail)
    cy.mockApi('GET', `/api/v1/coach/trainees/${lifter.uid}`, { trainee: lifter, blocks: [testBlock] })
    mockCoachHome()

    cy.visit('/blocks/b1/weeks/2/days/3')
    // A coach's trail includes the lifter's name.
    cy.get('nav[aria-label="Breadcrumb"]')
      .invoke('text')
      .should('eq', 'Home›Ada›Strength Block›Week 2›Day 3')
    cy.get('nav[aria-label="Breadcrumb"] [aria-current="page"]').should('have.text', 'Day 3')

    const steps: [string, string, string][] = [
      ['Week 2', '/blocks/b1/weeks/2', 'Training days'],
      ['Strength Block', '/blocks/b1', 'Weeks'],
      ['Ada', `/trainees/${lifter.uid}`, 'Workout blocks'],
      ['Home', '/', 'Your lifters'],
    ]
    for (const [crumb, path, heading] of steps) {
      cy.get('nav[aria-label="Breadcrumb"]').contains('a', crumb).click()
      cy.location('pathname').should('eq', path)
      cy.contains('h3', heading)
    }
  })
})
