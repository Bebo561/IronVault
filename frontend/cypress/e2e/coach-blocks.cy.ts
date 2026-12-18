import { blockDetail, coach, lifter, progress, testBlock } from '../support/data'
import { mockCoachHome } from '../support/mocks'

/** A coach managing one lifter (Ada) and her workout blocks. */
describe('Coach: lifters and blocks', () => {
  beforeEach(() => {
    cy.signInAs(coach)
  })

  describe("on Ada's page", () => {
    beforeEach(() => {
      cy.mockApi('GET', `/api/v1/coach/trainees/${lifter.uid}`, { trainee: lifter, blocks: [testBlock] })
      cy.visit(`/trainees/${lifter.uid}`)
      cy.contains('h2', 'Ada')
    })

    it('checks the form, then creates a block', () => {
      const created = {
        ...testBlock,
        id: 'b2',
        title: 'Peaking Block',
        description: 'Heavy singles',
        startDate: '2027-03-01T00:00:00Z',
        weeks: 3,
        status: 'upcoming',
      }
      cy.mockApi('POST', `/api/v1/coach/trainees/${lifter.uid}/workout-blocks`, created).as('createBlock')

      cy.contains('button', 'New block').click()

      // No title: the form says so and nothing is sent.
      cy.contains('button', 'Create block').click()
      cy.get('[role=alert]').should('have.text', 'Please enter a title.')
      cy.get('@createBlock.all').should('have.length', 0)

      cy.contains('label', 'Title').find('input').type('Peaking Block')
      cy.contains('label', 'Description').find('textarea').type('Heavy singles')
      cy.contains('label', 'Start date').find('input').clear().type('2027-03-01')
      cy.contains('label', /^Weeks/).find('input').clear().type('3')
      cy.contains('label', 'Days per week').find('input').clear().type('4')
      cy.contains('button', 'Create block').click()

      cy.wait('@createBlock')
        .its('request.body')
        .should('deep.equal', {
          title: 'Peaking Block',
          description: 'Heavy singles',
          startDate: '2027-03-01',
          weeks: 3,
          daysPerWeek: 4,
        })
      // The form closes and the new block comes first (newest start date).
      cy.contains('button', 'Create block').should('not.exist')
      cy.get('.workout-tile').should('have.length', 2).first().should('contain', 'Peaking Block')
    })

    it('checks the number of weeks', () => {
      cy.mockApi('POST', `/api/v1/coach/trainees/${lifter.uid}/workout-blocks`, testBlock).as('createBlock')

      cy.contains('button', 'New block').click()
      cy.contains('label', 'Title').find('input').type('Peaking Block')
      cy.contains('label', /^Weeks/).find('input').clear().type('0')
      cy.contains('button', 'Create block').click()

      cy.get('[role=alert]').should('have.text', 'Weeks must be between 1 and 52.')
      cy.get('@createBlock.all').should('have.length', 0)
    })

    it('removes the lifter after asking', () => {
      cy.confirmDialogs(true)
      cy.mockApi('DELETE', `/api/v1/coach/trainees/${lifter.uid}`, undefined, 204).as('remove')
      mockCoachHome([])

      cy.contains('button', 'Remove lifter').click()

      cy.get('@confirm').should('have.been.calledWithMatch', 'Remove Ada from your lifters?')
      cy.wait('@remove')
      cy.location('pathname').should('eq', '/')
      cy.contains("You don't have any lifters yet.")
    })

    it("opens the lifter's progress", () => {
      cy.mockApi('GET', `/api/v1/users/${lifter.uid}/progress`, progress)

      cy.contains('a', 'View progress').click()

      cy.location('pathname').should('eq', `/trainees/${lifter.uid}/progress`)
      cy.contains('h2', 'Ada’s progress')
    })
  })

  describe('on a block page', () => {
    beforeEach(() => {
      cy.mockApi('GET', '/api/v1/workout-blocks/b1', blockDetail).as('detail')
      cy.visit('/blocks/b1')
      cy.wait('@detail')
    })

    it('edits the block', () => {
      const renamed = { ...testBlock, title: 'Strength Block 2' }
      cy.mockApi('PUT', '/api/v1/coach/workout-blocks/b1', renamed).as('save')

      cy.contains('button', 'Edit block').click()
      cy.contains('label', 'Title').find('input').should('have.value', 'Strength Block').clear().type('Strength Block 2')

      // After saving, the page loads the block again (dates may have changed).
      cy.mockApi('GET', '/api/v1/workout-blocks/b1', { ...blockDetail, block: renamed })
      cy.contains('button', 'Save changes').click()

      cy.wait('@save').its('request.body').should('include', { title: 'Strength Block 2', weeks: 3, daysPerWeek: 4 })
      cy.contains('h2', 'Strength Block 2')
      cy.contains('button', 'Save changes').should('not.exist')
    })

    it('does nothing when the coach cancels the delete', () => {
      cy.confirmDialogs(false)
      cy.mockApi('DELETE', '/api/v1/coach/workout-blocks/b1', undefined, 204).as('delete')

      cy.contains('button', 'Delete block').click()

      cy.get('@confirm').should('have.been.calledWithMatch', 'Delete "Strength Block"?')
      cy.get('@delete.all').should('have.length', 0)
      cy.location('pathname').should('eq', '/blocks/b1')
    })

    it("deletes the block and goes back to the lifter's page", () => {
      cy.confirmDialogs(true)
      cy.mockApi('DELETE', '/api/v1/coach/workout-blocks/b1', undefined, 204).as('delete')
      cy.mockApi('GET', `/api/v1/coach/trainees/${lifter.uid}`, { trainee: lifter, blocks: [] })

      cy.contains('button', 'Delete block').click()

      cy.wait('@delete')
      cy.location('pathname').should('eq', `/trainees/${lifter.uid}`)
      cy.contains('No workout blocks yet.')
    })
  })
})
