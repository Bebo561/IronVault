import { CoachHome } from '../components/CoachHome'
import { useAuth } from '../contexts/auth'
import { useProfile } from '../contexts/profile'
import { TraineeHomePage } from './TraineeHomePage'

/** The home page. Coaches and trainees see different content. */
export function HomePage() {
  const { logout } = useAuth()
  const { profile } = useProfile()

  // Trainees get their own full home page with the app header.
  if (profile.role === 'trainee') {
    return <TraineeHomePage />
  }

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
          Welcome, {profile.displayName} <span className="role-badge">Coach</span>
        </h2>

        <CoachHome />
      </div>
    </main>
  )
}
