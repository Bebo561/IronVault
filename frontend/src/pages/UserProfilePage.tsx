import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { Avatar } from '../components/Avatar'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { ProfileDetails } from '../components/ProfileDetails'
import { ApiError } from '../lib/api'
import { getUserProfile, type UserProfile } from '../lib/users'

/**
 * Someone else's profile (read-only): a trainee looking at their coach, or a
 * coach looking at one of their lifters.
 */
export function UserProfilePage() {
  const { uid = '' } = useParams()
  const [person, setPerson] = useState<UserProfile | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getUserProfile(uid)
      .then(setPerson)
      .catch((err: unknown) => {
        // The backend says 404 for anyone who isn't your coach or lifter.
        if (err instanceof ApiError && err.status === 404) setError('Profile not found.')
        else setError(err instanceof Error ? err.message : String(err))
      })
  }, [uid])

  return (
    <div className="app-page">
      <AppHeader />
      <main className="app-main narrow">
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: person?.displayName ?? 'Profile' }]} />

        {error && <p className="error">{error}</p>}
        {!error && !person && <p className="muted">Loading…</p>}

        {person && (
          <div className="profile-card">
            <div className="lifter-header">
              <Avatar name={person.displayName} photoUrl={person.photoUrl} size="large" />
              <div>
                <h2>{person.displayName}</h2>
                <span className="role-badge">{person.role === 'coach' ? 'Coach' : 'Trainee'}</span>
                <p className="muted">{person.email}</p>
              </div>
            </div>
            <ProfileDetails profile={person} />
          </div>
        )}
      </main>
    </div>
  )
}
