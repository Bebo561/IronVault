import { Link } from 'react-router-dom'
import { formatDate } from '../lib/dates'
import type { WorkoutBlock } from '../lib/workouts'
import { StatusBadge } from './StatusBadge'

/** One tile in the trainee's grid of workout blocks. Clicking it opens the block. */
export function WorkoutBlockTile({ block }: { block: WorkoutBlock }) {
  const startWord = block.status === 'upcoming' ? 'Starts' : 'Started'

  return (
    <Link to={`/blocks/${block.id}`} className="workout-tile tile-link">
      <div className="workout-tile-top">
        <h4>{block.title}</h4>
        <StatusBadge status={block.status} />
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
    </Link>
  )
}
