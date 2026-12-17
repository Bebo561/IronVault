import { coach, lifter, loggedDayDetail, makeComment } from '../support/data'
import { mockTrainingPages } from '../support/mocks'

const DAY = '/blocks/b1/weeks/2/days/3'

/** The "how did it feel?" note and the comments on a training day. */
describe('Day notes and comments', () => {
  beforeEach(() => {
    mockTrainingPages(loggedDayDetail)
  })

  describe('as the lifter', () => {
    beforeEach(() => {
      cy.signInAs(lifter)
      cy.visit(DAY)
      cy.contains('h2', 'Week 2 · Day 3')
    })

    it('saves the "how did it feel?" note', () => {
      cy.mockApi('PUT', '/api/v1/trainee/workout-blocks/b1/weeks/2/days/3/summary', undefined, 204).as('save')

      cy.get('.summary-box textarea')
        .first()
        .should('have.value', 'Felt strong, slept well.')
        .clear()
        .type('Tired today, but the bar moved.')
      cy.contains('button', 'Save note').click()

      cy.wait('@save').its('request.body').should('deep.equal', { summary: 'Tired today, but the bar moved.' })
      cy.contains('[role=status]', 'Saved.')
    })

    it('replies to a video', () => {
      const text = 'Was my depth OK?'
      cy.mockApi(
        'POST',
        '/api/v1/workout-blocks/b1/weeks/2/days/3/comments',
        makeComment({ id: 'c2', authorId: lifter.uid, authorName: 'Ada', authorRole: 'trainee', text }),
      ).as('reply')

      cy.get('textarea[aria-label="Reply to Squat top set"]')
        .closest('form')
        .within(() => {
          // Nothing typed yet.
          cy.contains('button', 'Reply').should('be.disabled')
          cy.get('textarea').type(text)
          cy.contains('button', 'Reply').click()
          cy.get('textarea').should('have.value', '')
        })

      cy.wait('@reply').its('request.body').should('deep.equal', { videoId: 'v1', text })
      cy.contains('.comment', text).should('contain', 'Ada')
      // Only your own comments can be deleted.
      cy.get(`button[aria-label="Delete comment: ${text}"]`).should('exist')
      cy.get('button[aria-label="Delete comment: Great depth!"]').should('not.exist')
    })
  })

  describe('as the coach', () => {
    beforeEach(() => {
      cy.signInAs(coach)
      cy.visit(DAY)
      cy.contains('h2', 'Week 2 · Day 3')
    })

    it("reads the lifter's note without being able to change it", () => {
      cy.get('.summary-box').should('contain', 'Felt strong, slept well.')
      cy.contains('button', 'Save note').should('not.exist')
    })

    it('deletes their own comment', () => {
      cy.confirmDialogs(true)
      cy.mockApi('DELETE', '/api/v1/comments/c1', undefined, 204).as('delete')

      cy.contains('.comment', 'Great depth!').should('contain', 'Coach')
      cy.get('button[aria-label="Delete comment: Great depth!"]').click()

      cy.get('@confirm').should('have.been.calledWith', 'Delete this comment?')
      cy.wait('@delete')
      cy.contains('Great depth!').should('not.exist')
    })
  })
})
