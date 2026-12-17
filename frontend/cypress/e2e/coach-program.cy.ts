import { coach, loggedDayDetail, makeExercise } from '../support/data'
import { mockTrainingPages } from '../support/mocks'

/** A coach planning week 2, day 3 of Ada's block (squats and bench). */
describe('Coach: planning training days', () => {
  const squat = loggedDayDetail.exercises[0]
  const bench = loggedDayDetail.exercises[1]

  beforeEach(() => {
    cy.signInAs(coach)
    mockTrainingPages(loggedDayDetail)
  })

  describe('on the day page', () => {
    beforeEach(() => {
      cy.visit('/blocks/b1/weeks/2/days/3')
      cy.contains('h2', 'Week 2 · Day 3')
    })

    it('shows what the lifter logged, read-only', () => {
      cy.get('[aria-label="Squat logged sets"]')
        .should('contain', 'Set 1: 140 kg × 5 @ RPE 8 ✓')
        .and('contain', 'Set 2: 140 kg × 4 (not done)')
      cy.contains('.exercise-item', 'Bench').should('contain', 'Not logged yet.')

      // Coaches don't log sets or upload videos.
      cy.get('input[aria-label="Set 1 weight"]').should('not.exist')
      cy.contains('button', 'Upload video').should('not.exist')
    })

    it('adds an exercise', () => {
      const form = {
        name: 'Romanian deadlift',
        sets: 4,
        reps: 8,
        load: 100,
        loadUnit: 'kg',
        targetRpe: 7.5,
        notes: 'Slow on the way down',
      }
      cy.mockApi(
        'POST',
        '/api/v1/coach/workout-blocks/b1/weeks/2/days/3/exercises',
        makeExercise({ id: 'e3', order: 3, ...form, loadUnit: 'kg' }),
      ).as('add')

      cy.contains('button', 'Add exercise').click()
      cy.get('.exercise-form').within(() => {
        cy.contains('label', 'Exercise').find('input').type(form.name)
        cy.contains('label', 'Sets').find('input').clear().type('4')
        cy.contains('label', 'Reps').find('input').clear().type('8')
        cy.contains('label', 'Target RPE').find('input').type('7.5')
        cy.contains('label', 'Load').find('input').type('100')
        cy.contains('label', 'Unit').find('select').select('kg')
        cy.contains('label', 'Notes').find('textarea').type(form.notes)
        cy.contains('button', 'Add exercise').click()
      })

      cy.wait('@add').its('request.body').should('deep.equal', form)
      cy.get('.exercise-list > li').should('have.length', 3).last().should('contain', 'Romanian deadlift')
      cy.contains('.exercise-item', 'Romanian deadlift').should('contain', '4 × 8')
    })

    it('moves an exercise up', () => {
      cy.mockApi('PUT', `/api/v1/coach/exercises/${bench.id}/move`, [
        { ...bench, order: 1 },
        { ...squat, order: 2 },
      ]).as('move')

      cy.get('button[aria-label="Move Squat up"]').should('be.disabled')
      cy.get('button[aria-label="Move Bench up"]').click()

      cy.wait('@move').its('request.body').should('deep.equal', { direction: 'up' })
      cy.get('.exercise-list > li').first().should('contain', 'Bench')
      cy.get('button[aria-label="Move Bench up"]').should('be.disabled')
    })

    it('edits an exercise', () => {
      cy.mockApi('PUT', `/api/v1/coach/exercises/${bench.id}`, { ...bench, reps: 8 }).as('edit')

      cy.contains('.exercise-item', 'Bench').contains('button', 'Edit').click()
      cy.contains('label', 'Exercise').find('input').should('have.value', 'Bench')
      cy.contains('label', 'Reps').find('input').clear().type('8')
      cy.contains('button', 'Save changes').click()

      cy.wait('@edit').its('request.body').should('include', { name: 'Bench', sets: 4, reps: 8, load: 90 })
      cy.contains('.exercise-item', 'Bench').should('contain', '4 × 8')
    })

    it('warns before deleting an exercise the lifter has logged', () => {
      cy.confirmDialogs(true)
      cy.mockApi('DELETE', `/api/v1/coach/exercises/${squat.id}`, undefined, 204).as('delete')

      cy.contains('.exercise-item', 'Squat').contains('button', 'Delete').click()

      cy.get('@confirm').should('have.been.calledWithMatch', 'The lifter has logged sets for it')
      cy.wait('@delete')
      cy.get('.exercise-list > li').should('have.length', 1).and('contain', 'Bench')
    })
  })

  it("copies a week's program to another week", () => {
    cy.mockApi('POST', '/api/v1/coach/workout-blocks/b1/weeks/2/copy', { copied: 4 }).as('copy')
    cy.visit('/blocks/b1/weeks/2')
    cy.confirmDialogs(true)

    cy.contains('button', 'Copy this week to…').click()
    cy.get('.copy-week-panel').within(() => {
      // Later weeks start ticked (copying forward is the usual case).
      cy.contains('label', 'Week 1').find('input').should('not.be.checked')
      cy.contains('label', 'Week 3').find('input').should('be.checked')

      // Nothing ticked: the panel says so and asks nothing.
      cy.contains('label', 'Week 3').find('input').uncheck()
      cy.contains('button', /^Copy$/).click()
      cy.get('[role=alert]').should('have.text', 'Choose at least one week.')
      cy.get('@confirm').should('not.have.been.called')

      cy.contains('label', 'Week 1').find('input').check()
      cy.contains('label', 'Week 3').find('input').check()
      cy.contains('button', /^Copy$/).click()
    })

    cy.get('@confirm').should('have.been.calledWithMatch', 'Copy week 2 to week 1, 3?')
    cy.wait('@copy').its('request.body').should('deep.equal', { toWeeks: [1, 3] })
    cy.contains('[role=status]', 'Copied to week 1, 3.')
  })
})
