import { createContext, useContext } from 'react'
import type { User } from 'firebase/auth'

export interface AuthContextValue {
  /** The signed-in Firebase user, or null when signed out. */
  user: User | null
  /** True while Firebase is checking if someone is already signed in. */
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  signup: (displayName: string, email: string, password: string) => Promise<void>
  loginWithGoogle: () => Promise<void>
  logout: () => Promise<void>
  /** Emails a "reset your password" link (Firebase sends it). */
  resetPassword: (email: string) => Promise<void>
  /**
   * False when the user signed up with email and password and hasn't clicked
   * the link in the verification email yet. (Google accounts are already
   * verified.) True when signed out.
   */
  emailVerified: boolean
  /** Sends the verification email again. */
  resendVerification: () => Promise<void>
  /** Asks Firebase again whether the email is verified (after they click the link). */
  refreshVerification: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)

/** Use this in any component to get the current user and the auth functions. */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}
