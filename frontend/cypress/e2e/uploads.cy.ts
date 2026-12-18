import { lifter } from '../support/data'
import { mockTrainingPages } from '../support/mocks'
import { fakeFile, mockStorage, storageUrl } from '../support/storage'

describe('Uploads', () => {
  beforeEach(() => {
    cy.signInAs(lifter)
  })

  describe('profile photo', () => {
    beforeEach(() => {
      mockStorage()
      cy.visit('/profile')
    })

    it('uploads a photo and saves its link on the profile', () => {
      cy.mockApi('PUT', '/api/v1/users/me', { ...lifter, photoUrl: storageUrl('profile-photos/user-123') }).as('save')

      cy.get('input[aria-label="Profile photo file"]').selectFile(fakeFile('me.png', 'image/png'), { force: true })

      cy.wait('@storageUpload').its('request.query.name').should('eq', 'profile-photos/user-123')
      cy.wait('@save')
        .its('request.body.photoUrl')
        .should('match', /profile-photos%2Fuser-123\?alt=media&token=token-123&v=\d+$/)
      cy.contains('[role=status]', 'Photo updated.')
      cy.contains('button', 'Remove photo')
    })

    it('refuses an SVG', () => {
      cy.get('input[aria-label="Profile photo file"]').selectFile(fakeFile('me.svg', 'image/svg+xml'), { force: true })

      cy.get('[role=alert]').should('have.text', 'Please choose a JPG, PNG, WebP or GIF image.')
      cy.get('@storageUpload.all').should('have.length', 0)
    })

    it('refuses a photo over 2 MB', () => {
      cy.get('input[aria-label="Profile photo file"]').selectFile(fakeFile('big.png', 'image/png', 3 * 1024 * 1024), {
        force: true,
      })

      cy.get('[role=alert]').should('have.text', 'That image is too big. Please choose one under 2 MB.')
      cy.get('@storageUpload.all').should('have.length', 0)
    })
  })

  describe('workout video', () => {
    beforeEach(() => {
      mockTrainingPages()
      mockStorage()
      cy.visit('/blocks/b1/weeks/2/days/3')
      cy.contains('button', 'Upload video').click()
      cy.contains('label', 'Title').find('input').type('Squat top set')
    })

    it('asks for a video when none is chosen', () => {
      cy.contains('button', /^Upload$/).click()
      cy.get('[role=alert]').should('have.text', 'Please choose a video.')
    })

    it('refuses a file that is not a video', () => {
      cy.contains('label', 'Video file').find('input').selectFile(fakeFile('notes.txt', 'text/plain'))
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
