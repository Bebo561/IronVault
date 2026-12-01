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
