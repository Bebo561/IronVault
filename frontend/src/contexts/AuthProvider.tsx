import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import { auth, googleProvider } from '../lib/firebase'
import { createUserProfile } from '../lib/users'
import { AuthContext, type AuthContextValue } from './auth'

/**
 * Wraps the app and keeps track of who is signed in.
 * All the actual sign-in work is done by Firebase's built-in functions.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // Firebase calls this whenever the user signs in or out.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser)
      setLoading(false)
    })
    return unsubscribe
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,

      login: async (email, password) => {
        await signInWithEmailAndPassword(auth, email, password)
      },

      signup: async (displayName, email, password) => {
        // 1. Create the account in Firebase Auth (this also signs the user in).
        const result = await createUserWithEmailAndPassword(auth, email, password)
        // 2. Save their name on the Firebase account.
        await updateProfile(result.user, { displayName })
        // 3. Save their profile in our Go backend.
        await createUserProfile(displayName)
      },

      loginWithGoogle: async () => {
        const result = await signInWithPopup(auth, googleProvider)
        // Make sure Google users also have a profile in our backend.
        await createUserProfile(result.user.displayName ?? '')
      },

      logout: () => signOut(auth),
    }),
    [user, loading],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
