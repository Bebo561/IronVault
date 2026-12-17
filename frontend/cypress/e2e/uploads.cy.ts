import { lifter } from '../support/data'
import { mockTrainingPages } from '../support/mocks'

/** Firebase Storage, which the browser uploads to directly (not through our API). */
const STORAGE = 'firebasestorage.googleapis.com'
const BUCKET = 'ironvault-e2e.appspot.com' // VITE_FIREBASE_STORAGE_BUCKET in .env.e2e

/** A tiny file made in memory, for cy.selectFile. */
function file(fileName: string, mimeType: string, size = 16) {
  return { contents: Cypress.Buffer.alloc(size), fileName, mimeType }
}

describe('Uploads', () => {
  beforeEach(() => {
    cy.signInAs(lifter)
  })

  describe('profile photo', () => {
    beforeEach(() => {
      cy.intercept({ method: 'POST', hostname: STORAGE }).as('storageUpload')
      cy.visit('/profile')
    })

    it('uploads a photo and saves its link on the profile', () => {
      // What Firebase Storage says about the uploaded file. The download link
      // is built from downloadTokens.
      const metadata = {
        name: `profile-photos/${lifter.uid}`,
        bucket: BUCKET,
        contentType: 'image/png',
        size: '16',
        downloadTokens: 'token-123',
      }
      cy.intercept({ method: 'POST', hostname: STORAGE, pathname: `/v0/b/${BUCKET}/o` }, metadata).as('upload')
      cy.intercept({ method: 'GET', hostname: STORAGE, url: /profile-photos%2Fuser-123/ }, (req) => {
        // ?alt=media is the picture itself; without it, the file's details.
        if (req.query.alt === 'media') req.reply({ statusCode: 200, body: '', headers: { 'content-type': 'image/png' } })
        else req.reply(metadata)
      })
      const photoUrl = `https://${STORAGE}/v0/b/${BUCKET}/o/profile-photos%2Fuser-123?alt=media&token=token-123`
      cy.mockApi('PUT', '/api/v1/users/me', { ...lifter, photoUrl }).as('save')

      cy.get('input[aria-label="Profile photo file"]').selectFile(file('me.png', 'image/png'), { force: true })

      cy.wait('@upload').its('request.url').should('include', 'name=profile-photos%2Fuser-123')
      cy.wait('@save')
        .its('request.body.photoUrl')
        .should('match', /profile-photos%2Fuser-123\?alt=media&token=token-123&v=\d+$/)
      cy.contains('[role=status]', 'Photo updated.')
      cy.contains('button', 'Remove photo')
    })

    it('refuses an SVG', () => {
      cy.get('input[aria-label="Profile photo file"]').selectFile(file('me.svg', 'image/svg+xml'), { force: true })

      cy.get('[role=alert]').should('have.text', 'Please choose a JPG, PNG, WebP or GIF image.')
      cy.get('@storageUpload.all').should('have.length', 0)
    })

    it('refuses a photo over 2 MB', () => {
      cy.get('input[aria-label="Profile photo file"]').selectFile(file('big.png', 'image/png', 3 * 1024 * 1024), {
        force: true,
      })

      cy.get('[role=alert]').should('have.text', 'That image is too big. Please choose one under 2 MB.')
      cy.get('@storageUpload.all').should('have.length', 0)
    })
  })

  describe('workout video', () => {
    beforeEach(() => {
      mockTrainingPages()
      cy.intercept({ method: 'POST', hostname: STORAGE }).as('storageUpload')
      cy.visit('/blocks/b1/weeks/2/days/3')
      cy.contains('button', 'Upload video').click()
      cy.contains('label', 'Title').find('input').type('Squat top set')
    })

    it('asks for a video when none is chosen', () => {
      cy.contains('button', /^Upload$/).click()
      cy.get('[role=alert]').should('have.text', 'Please choose a video.')
    })

    it('refuses a file that is not a video', () => {
      cy.contains('label', 'Video file').find('input').selectFile(file('notes.txt', 'text/plain'))
      cy.contains('button', /^Upload$/).click()

      cy.get('[role=alert]').should('have.text', 'Please choose an MP4, MOV or WebM video.')
      cy.get('@storageUpload.all').should('have.length', 0)
    })

    it('closes the form on Cancel', () => {
      cy.contains('button', 'Cancel').click()
      cy.contains('Upload a workout video').should('not.exist')
      cy.contains('button', 'Upload video')
    })
  })
})
