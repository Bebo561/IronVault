import { useEffect, useMemo, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/auth'
import { ProfileContext } from '../contexts/profile'
import { loadMyProfile, type UserProfile } from '../lib/users'
import { VerifyEmailBanner } from './VerifyEmailBanner'

/**
 * Wraps every page that needs a signed-in user. It:
 *   1. sends signed-out users to /login,
 *   2. loads the user's profile from the backend,
 *   3. sends users who haven't picked a role yet to /choose-role,
 *   4. makes the profile available to the pages inside (see useProfile),
 *   5. shows the "verify your email" reminder when needed.
 */
export function ProtectedLayout() {
  const { user, loading, logout } = useAuth()
  const location = useLocation()
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [error, setError] = useState('')

  // Load the profile once we know who is signed in.
  useEffect(() => {
    if (!user) return
    let cancelled = false // ignore the result if the user changes before it arrives
    loadMyProfile(user.displayName ?? '')
      .then((p) => {
        if (!cancelled) setProfile(p)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      cancelled = true
    }
  }, [user])

  const contextValue = useMemo(
    () => (profile ? { profile, setProfile } : undefined),
    [profile],
  )

  if (loading) {
    return <p className="muted center">Loading…</p>
  }
  if (!user) {
    return <Navigate to="/login" replace />
  }
  if (error) {
    return (
      <main className="auth-page">
        <div className="auth-card">
          <p className="error">Could not load your profile: {error}</p>
          <button type="button" className="secondary" onClick={() => void logout()}>
            Sign out
          </button>
        </div>
      </main>
    )
  }
  if (!profile || !contextValue) {
    return <p className="muted center">Loading your profile…</p>
  }

  // First login: the user must pick a role before anything else.
  const onChooseRolePage = location.pathname === '/choose-role'
  if (profile.role === '' && !onChooseRolePage) {
    return <Navigate to="/choose-role" replace />
  }
  if (profile.role !== '' && onChooseRolePage) {
    return <Navigate to="/" replace />
  }

  return (
    <ProfileContext.Provider value={contextValue}>
      <VerifyEmailBanner />
      <Outlet />
    </ProfileContext.Provider>
  )
}
