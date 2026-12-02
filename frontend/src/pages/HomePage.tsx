import { CoachHome } from '../components/CoachHome'
import { TraineeHome } from '../components/TraineeHome'
import { useAuth } from '../contexts/auth'
import { useProfile } from '../contexts/profile'

/** The home page. Coaches and trainees see different content. */
export function HomePage() {
  const { logout } = useAuth()
  const { profile } = useProfile()

  return (
    <main className="auth-page">
      <div className="auth-card wide">
        <header className="dashboard-header">
          <h1 className="brand">IronVault</h1>
          <button type="button" className="secondary small" onClick={() => void logout()}>
            Sign out
          </button>
        </header>

        <h2>
          Welcome, {profile.displayName}{' '}
          <span className="role-badge">{profile.role === 'coach' ? 'Coach' : 'Trainee'}</span>
        </h2>

        {profile.role === 'coach' ? <CoachHome /> : <TraineeHome email={profile.email} />}
      </div>
    </main>
  )
}
