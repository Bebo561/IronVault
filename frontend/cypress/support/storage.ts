/**
 * A fake Firebase Storage. The app uploads photos and videos straight from
 * the browser to Google's servers (not through our API), so the tests answer
 * those requests here instead.
 *
 * Files under 256 KB are sent in one request, which is all the tests need.
 */

export const STORAGE_HOST = 'firebasestorage.googleapis.com'
/** VITE_FIREBASE_STORAGE_BUCKET in .env.e2e. */
export const BUCKET = 'ironvault-e2e.appspot.com'
/** The download token every fake file gets. */
const TOKEN = 'token-123'

/** The link getDownloadURL() gives for a file, e.g. storageUrl('profile-photos/user-123'). */
export function storageUrl(path: string): string {
  return `https://${STORAGE_HOST}/v0/b/${BUCKET}/o/${encodeURIComponent(path)}?alt=media&token=${TOKEN}`
}

/** What Storage says about a file (getDownloadURL builds the link from downloadTokens). */
function metadata(path: string) {
  return { name: path, bucket: BUCKET, size: '16', downloadTokens: TOKEN }
}

/** The file's path from a URL like /v0/b/<bucket>/o/workout-videos%2F... */
function pathFromUrl(url: string): string {
  return decodeURIComponent(new URL(url).pathname.split('/o/')[1] ?? '')
}

/**
 * Accepts any upload, answers download-link lookups, and "deletes" files.
 * Aliases: @storageUpload (check request.query.name for the path) and @storageDelete.
 */
export function mockStorage() {
  cy.intercept({ method: 'POST', hostname: STORAGE_HOST }, (req) => {
    req.reply(metadata(String(req.query.name)))
  }).as('storageUpload')

  cy.intercept({ method: 'GET', hostname: STORAGE_HOST }, (req) => {
    // ?alt=media is the file itself (an empty one is fine); without it, its details.
    if (req.query.alt === 'media') req.reply({ statusCode: 200, body: '' })
    else req.reply(metadata(pathFromUrl(req.url)))
  })

  cy.intercept({ method: 'DELETE', hostname: STORAGE_HOST }, { statusCode: 204 }).as('storageDelete')
}

/** A small file made in memory, for cy.selectFile. */
export function fakeFile(fileName: string, mimeType: string, size = 16) {
  return { contents: Cypress.Buffer.alloc(size), fileName, mimeType }
}
