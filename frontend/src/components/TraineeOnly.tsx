import { Navigate, Outlet } from 'react-router-dom'
import { useProfile } from '../contexts/profile'

/** Wraps pages only trainees can see. Anyone else goes back to the home page. */
export function TraineeOnly() {
  const { profile } = useProfile()
  if (profile.role !== 'trainee') {
    return <Navigate to="/" replace />
  }
  return <Outlet />
}
