import { Navigate, Outlet } from 'react-router-dom'
import { useProfile } from '../contexts/profile'

/** Wraps pages only coaches can see. Anyone else goes back to the home page. */
export function CoachOnly() {
  const { profile } = useProfile()
  if (profile.role !== 'coach') {
    return <Navigate to="/" replace />
  }
  return <Outlet />
}
