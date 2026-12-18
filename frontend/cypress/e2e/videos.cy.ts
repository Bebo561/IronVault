import { coach, dayDetail, lifter, loggedDayDetail, makeVideo } from '../support/data'
import { mockTrainingPages } from '../support/mocks'
import { fakeFile, mockStorage, storageUrl } from '../support/storage'

const DAY = '/blocks/b1/weeks/2/days/3'
const ADD_VIDEO = '/api/v1/trainee/workout-blocks/b1/weeks/2/days/3/videos'

/** Workout videos on a training day: upload, edit and delete. */
describe('Workout videos', () => {
  describe('uploading', () => {
    beforeEach(() => {
      cy.signInAs(lifter)
      mockTrainingPages(dayDetail) // no videos yet
      mockStorage()
      cy.visit(DAY)
      cy.contains('No videos yet. Upload your first set!')

      cy.contains('button', 'Upload video').click()
      cy.contains('label', 'Video file').find('input').selectFile(fakeFile('squat set.mp4', 'video/mp4'))
      cy.contains('label', 'Title').find('input').type('Squat top set')
      cy.contains('label', 'Note').find('textarea').type('Felt fast')
    })

    it('uploads the file, then saves its details', () => {
      // The backend answers with the saved video, built from what was sent.
      cy.intercept({ method: 'POST', pathname: ADD_VIDEO }, (req) => {
        req.reply(makeVideo({ ...req.body, id: 'v2' }))
      }).as('addVideo')

      cy.contains('button', /^Upload$/).click()

      // 1. The file goes to Firebase Storage, under the lifter's folder.
      //    (Unusual characters in the name, like the space, become "_".)
      cy.wait('@storageUpload')
        .its('request.query.name')
        .should('match', /^workout-videos\/user-123\/b1\/\d+-squat_set\.mp4$/)
        .then((path) => {
          // 2. Our backend gets the title, note and where the file is.
          cy.wait('@addVideo')
            .its('request.body')
            .should('deep.equal', {
              title: 'Squat top set',
              note: 'Felt fast',
              videoUrl: storageUrl(String(path)),
              storagePath: path,
            })
        })

      // The form closes and the new video is on the page.
      cy.contains('Upload a workout video').should('not.exist')
      cy.contains('.video-card', 'Squat top set').should('contain', 'Felt fast')
      cy.contains('No videos yet').should('not.exist')
    })

    it('removes the uploaded file if saving its details fails', () => {
      cy.mockApi('POST', ADD_VIDEO, { message: 'could not save the video' }, 500)

      cy.contains('button', /^Upload$/).click()

      cy.get('[role=alert]').should('have.text', 'could not save the video')
      // The file isn't left behind in Storage.
      cy.wait('@storageUpload')
      cy.wait('@storageDelete')
      // The form stays open to try again.
      cy.contains('Upload a workout video')
      cy.contains('button', /^Upload$/).should('be.enabled')
    })
  })

  describe('an uploaded video', () => {
    beforeEach(() => {
      cy.signInAs(lifter)
      mockTrainingPages(loggedDayDetail) // video v1 "Squat top set" with a comment
      mockStorage()
      cy.visit(DAY)
    })

    it('can be edited', () => {
      cy.mockApi('PUT', '/api/v1/trainee/videos/v1', makeVideo({ title: 'Squat 150 × 5', note: 'PR!' })).as('edit')

      cy.contains('.video-card', 'Squat top set').contains('button', 'Edit').click()
      cy.contains('.video-card label', 'Title').find('input').clear().type('Squat 150 × 5')
      cy.contains('.video-card label', 'Note').find('textarea').clear().type('PR!')
      cy.contains('.video-card button', 'Save').click()

      cy.wait('@edit').its('request.body').should('deep.equal', { title: 'Squat 150 × 5', note: 'PR!' })
      cy.contains('.video-card h4', 'Squat 150 × 5')
      cy.contains('.video-card', 'PR!')
    })

    it('puts the old title back when editing is cancelled', () => {
      cy.contains('.video-card', 'Squat top set').contains('button', 'Edit').click()
      cy.contains('.video-card label', 'Title').find('input').clear().type('Oops')
      cy.contains('.video-card button', 'Cancel').click()

      cy.contains('.video-card h4', 'Squat top set')
      cy.contains('.video-card', 'Squat top set').contains('button', 'Edit').click()
      cy.contains('.video-card label', 'Title').find('input').should('have.value', 'Squat top set')
    })

    it('is kept when the lifter cancels the delete', () => {
      cy.confirmDialogs(false)
      cy.mockApi('DELETE', '/api/v1/trainee/videos/v1', undefined, 204).as('delete')

      cy.contains('.video-card', 'Squat top set').contains('button', 'Delete').click()

      cy.get('@confirm').should('have.been.calledWith', 'Delete "Squat top set"? This can\'t be undone.')
      cy.get('@delete.all').should('have.length', 0)
      cy.contains('.video-card', 'Squat top set')
    })

    it('is deleted, with its file and comments', () => {
      cy.confirmDialogs(true)
      cy.mockApi('DELETE', '/api/v1/trainee/videos/v1', undefined, 204).as('delete')
      cy.contains('.video-card', 'Great depth!') // the coach's comment on it

      cy.contains('.video-card', 'Squat top set').contains('button', 'Delete').click()

      cy.wait('@delete')
      cy.wait('@storageDelete').its('request.url').should('include', encodeURIComponent(makeVideo().storagePath))
      cy.get('.video-card').should('not.exist')
      cy.contains('Great depth!').should('not.exist')
      cy.contains('No videos yet. Upload your first set!')
    })
  })

  it("lets the coach watch but not change the lifter's videos", () => {
    cy.signInAs(coach)
    mockTrainingPages(loggedDayDetail)
    mockStorage()
    cy.visit(DAY)

    cy.contains('.video-card', 'Squat top set').within(() => {
      cy.get('video').should('have.attr', 'src', makeVideo().videoUrl)
      // No Edit or Delete for the video itself. (The coach can still delete
      // their own comment on it, further down the card.)
      cy.get('.video-card-body > .button-row').should('not.exist')
      cy.contains('button', 'Edit').should('not.exist')
      cy.get('button[aria-label="Delete comment: Great depth!"]').should('exist')
    })
  })
})
