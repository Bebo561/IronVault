import { useEffect, useState } from 'react'
import { useAuth } from '../contexts/auth'
import { getMyProfile, type UserProfile } from '../lib/users'

export function DashboardPage() {
  const { logout } = useAuth()
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [error, setError] = useState('')

  // Load the user's profile from the Go backend when the page opens.
  useEffect(() => {
    getMyProfile()
      .then(setProfile)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)))
  }, [])

  return (
    <main className="auth-page">
      <div className="auth-card">
        <header className="dashboard-header">
          <h1 className="brand">IronVault</h1>
          <button type="button" className="secondary small" onClick={() => void logout()}>
            Sign out
          </button>
        </header>

        {profile && (
          <>
            <h2>Welcome, {profile.displayName}</h2>
            <p className="muted">{profile.email}</p>
            <p className="muted">
              Member since {new Date(profile.createdAt).toLocaleDateString()}
            </p>
          </>
        )}
        {error && <p className="error">Could not load your profile: {error}</p>}
        {!profile && !error && <p className="muted">Loading your profile…</p>}
      </div>
    </main>
  )
}
