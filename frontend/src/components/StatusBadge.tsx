import type { WorkoutStatus } from '../lib/workouts'

const labels: Record<WorkoutStatus, string> = {
  upcoming: 'Upcoming',
  active: 'Active',
  completed: 'Completed',
}

/** The colored Upcoming / Active / Completed label on workout blocks. */
export function StatusBadge({ status }: { status: WorkoutStatus }) {
  return <span className={`status-badge ${status}`}>{labels[status]}</span>
}
