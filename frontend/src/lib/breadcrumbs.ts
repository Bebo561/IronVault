import type { Crumb } from '../components/Breadcrumbs'
import type { Role } from './users'
import type { UserSummary } from './workouts'

/**
 * The first breadcrumbs on the block, week and day pages.
 * Trainees start at Home. Coaches also get the lifter's page, e.g. Home › Alex.
 */
export function startCrumbs(role: Role | '', trainee: UserSummary | undefined): Crumb[] {
  const crumbs: Crumb[] = [{ label: 'Home', to: '/' }]
  if (role === 'coach' && trainee) {
    crumbs.push({ label: trainee.displayName, to: `/trainees/${trainee.uid}` })
  }
  return crumbs
}
