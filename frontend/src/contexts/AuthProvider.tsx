import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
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
  // Firebase changes user.emailVerified in place (after user.reload()), which
  // React can't see, so we keep our own copy.
  const [emailVerified, setEmailVerified] = useState(true)

  // Firebase calls this whenever the user signs in or out.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser)
      setEmailVerified(firebaseUser?.emailVerified ?? true)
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
        // 4. Email them a link to prove the address is theirs. If this fails
        //    they can press "Resend" on the banner, so don't stop sign-up.
        setEmailVerified(false)
        try {
          await sendEmailVerification(result.user)
        } catch {
          // ignore: see above
        }
      },

      loginWithGoogle: async () => {
        const result = await signInWithPopup(auth, googleProvider)
        // Make sure Google users also have a profile in our backend.
        await createUserProfile(result.user.displayName ?? '')
      },

      logout: () => signOut(auth),

      resetPassword: (email) => sendPasswordResetEmail(auth, email),

      emailVerified,

      resendVerification: async () => {
        if (auth.currentUser) await sendEmailVerification(auth.currentUser)
      },

      refreshVerification: async () => {
        if (!auth.currentUser) return
        await auth.currentUser.reload() // fetches the latest account info
        setEmailVerified(auth.currentUser.emailVerified)
      },
    }),
    [user, loading, emailVerified],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
