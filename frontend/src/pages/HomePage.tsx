import { useProfile } from '../contexts/profile'
import { CoachHomePage } from './CoachHomePage'
import { TraineeHomePage } from './TraineeHomePage'

/** The home page. Coaches and trainees each get their own. */
export function HomePage() {
  const { profile } = useProfile()
  return profile.role === 'coach' ? <CoachHomePage /> : <TraineeHomePage />
}
