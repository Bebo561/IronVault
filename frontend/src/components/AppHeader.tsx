import { Link } from 'react-router-dom'
import { useProfile } from '../contexts/profile'
import { Avatar } from './Avatar'

/**
 * The bar at the top of the signed-in pages: the site name in the middle
 * and a Profile button on the right.
 */
export function AppHeader() {
  const { profile } = useProfile()

  return (
    <header className="app-header">
      {/* Empty left column so the title stays exactly in the middle */}
      <div />

      <Link to="/" className="app-title">
        Iron<span className="accent">Vault</span>
      </Link>

      <div className="app-header-right">
        <Link to="/profile" className="profile-button" aria-label="Profile">
          <Avatar name={profile.displayName} photoUrl={profile.photoUrl} />
          <span className="profile-label">Profile</span>
        </Link>
      </div>
    </header>
  )
}
