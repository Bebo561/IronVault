import { useMemo, useState, type ReactNode } from 'react'
import type { User } from 'firebase/auth'
import { createUserProfile } from '../lib/users'
import { AuthContext, type AuthContextValue } from './auth'

/**
 * A pretend sign-in, ONLY for the Cypress end-to-end tests (`npm run e2e`).
 *
 * main.tsx uses this instead of the real AuthProvider when the app runs with
 * VITE_E2E=true (see .env.e2e). It never talks to Firebase: the "signed-in
 * user" is just saved in localStorage, so a test can sign someone in before
 * the page even loads (see cy.signInAs in cypress/support/commands.ts).
 *
 * This is safe: production builds don't set VITE_E2E, so this file isn't even
 * in the built app, and the Go backend still demands a real Firebase token.
 */

/** The localStorage key the tests use too (cypress/support/commands.ts). */
const STORAGE_KEY = 'ironvault-e2e-auth'

/** The pretend user saved in localStorage. */
interface FakeUser {
  uid: string
  email: string
  displayName: string
  emailVerified: boolean
}

/** Typing this password on the login page makes sign-in fail, to test errors. */
const WRONG_PASSWORD = 'wrong-password'

function readUser(): FakeUser | null {
  const saved = localStorage.getItem(STORAGE_KEY)
  return saved ? (JSON.parse(saved) as FakeUser) : null
}

function saveUser(user: FakeUser | null) {
  if (user) localStorage.setItem(STORAGE_KEY, JSON.stringify(user))
  else localStorage.removeItem(STORAGE_KEY)
}

/** Makes a pretend user from an email, e.g. "ada@example.com" → "ada". */
function userFromEmail(email: string, displayName = email.split('@')[0]): FakeUser {
  return { uid: `e2e-${email}`, email, displayName, emailVerified: true }
}

/** The pages only read uid, email and displayName, so that's all we fill in. */
function toFirebaseUser(user: FakeUser): User {
  return { uid: user.uid, email: user.email, displayName: user.displayName } as User
}

/** Firebase's errors have a code; the pages turn it into a message. */
function authError(code: string): Error {
  return Object.assign(new Error(code), { code })
}

export function FakeAuthProvider({ children }: { children: ReactNode }) {
  // Whoever the test signed in (or null).
  const [user, setUser] = useState<FakeUser | null>(readUser)

  /** Signs in (or out) and remembers it across page reloads. */
  function changeUser(next: FakeUser | null) {
    saveUser(next)
    setUser(next)
  }

  const value = useMemo<AuthContextValue>(
    () => ({
      user: user ? toFirebaseUser(user) : null,
      loading: false,

      login: async (email, password) => {
        if (password === WRONG_PASSWORD) throw authError('auth/invalid-credential')
        // Keep the user the test set up if it's the same email (it may say "not verified").
        const saved = readUser()
        changeUser(saved?.email === email ? saved : userFromEmail(email))
      },

      signup: async (displayName, email) => {
        // Like the real one: sign in, save the profile in the backend, and
        // the email starts out unverified.
        changeUser({ ...userFromEmail(email, displayName), emailVerified: false })
        await createUserProfile(displayName)
      },

      loginWithGoogle: async () => {
        const google = userFromEmail('google.lifter@example.com', 'Google Lifter')
        changeUser(google)
        await createUserProfile(google.displayName)
      },

      logout: async () => changeUser(null),

      resetPassword: async () => {},

      emailVerified: user?.emailVerified ?? true,

      resendVerification: async () => {},

      // A test "verifies" the email by changing localStorage, then clicks
      // "I've verified"; this reads it again, like Firebase's user.reload().
      refreshVerification: async () => setUser(readUser()),
    }),
    [user],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
