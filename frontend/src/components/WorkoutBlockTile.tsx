import type { WorkoutBlock, WorkoutStatus } from '../lib/workouts'

const statusLabels: Record<WorkoutStatus, string> = {
  upcoming: 'Upcoming',
  active: 'Active',
  completed: 'Completed',
}

/** Formats "2027-01-04T00:00:00Z" as "Jan 4, 2027". */
function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC', // dates are saved in UTC; don't shift them a day in other time zones
  })
}

/** One tile in the trainee's grid of workout blocks. */
export function WorkoutBlockTile({ block }: { block: WorkoutBlock }) {
  const startWord = block.status === 'upcoming' ? 'Starts' : 'Started'

  return (
    <article className="workout-tile">
      <div className="workout-tile-top">
        <h4>{block.title}</h4>
        <span className={`status-badge ${block.status}`}>{statusLabels[block.status]}</span>
      </div>
      {block.description && <p className="workout-description">{block.description}</p>}
      <p className="workout-meta">
        <span>
          {block.weeks} {block.weeks === 1 ? 'week' : 'weeks'}
        </span>
        <span>
          {startWord} {formatDate(block.startDate)}
        </span>
      </p>
    </article>
  )
}
