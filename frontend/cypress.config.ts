import { defineConfig } from 'cypress'

/**
 * Cypress end-to-end tests. They open the real app in a browser and click
 * through it like a user would.
 *
 * Run them with `npm run e2e` (headless) or `npm run cy:open` (watch them run).
 * Both start the app with `vite --mode e2e`, which uses .env.e2e: a fake
 * sign-in instead of Firebase. The tests answer every /api call themselves
 * (cy.intercept), so no backend is needed.
 */
export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:5174',
    specPattern: 'cypress/e2e/**/*.cy.ts',
    supportFile: 'cypress/support/e2e.ts',
    viewportWidth: 1280,
    viewportHeight: 800,
  },
  // Screenshots of failures are kept (cypress/screenshots); videos are not.
  video: false,
})
