/**
 * Runs before every Cypress test file. Loads our custom commands and makes
 * sure no test talks to a real backend.
 */
import './commands'

beforeEach(() => {
  // Any /api call a test didn't set up gets a 501 error, so a missing mock
  // shows up as an error message on the page instead of the test hanging.
  // (Mocks added inside a test take priority over this one.)
  cy.intercept({ pathname: /^\/api\// }, { statusCode: 501, body: { message: 'Not mocked in this test' } })
  // The same for Firebase Storage (uploads and video files).
  cy.intercept({ hostname: 'firebasestorage.googleapis.com' }, { statusCode: 501, body: {} })
})
