import { Link } from 'react-router-dom'
import type { UserProfile } from '../lib/users'
import { Avatar } from './Avatar'

/** One tile in the coach's grid of lifters. Clicking it opens the lifter's page. */
export function LifterTile({ lifter }: { lifter: UserProfile }) {
  return (
    <Link to={`/trainees/${lifter.uid}`} className="lifter-tile tile-link">
      <Avatar name={lifter.displayName} photoUrl={lifter.photoUrl} size="large" />
      <div className="lifter-tile-text">
        <strong>{lifter.displayName}</strong>
        <span className="muted">{lifter.email}</span>
      </div>
    </Link>
  )
}
