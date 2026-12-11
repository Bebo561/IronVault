import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { Avatar } from '../components/Avatar'
import { WorkoutBlockTile } from '../components/WorkoutBlockTile'
import { useProfile } from '../contexts/profile'
import {
  acceptCoachRequest,
  declineCoachRequest,
  getCoachRequest,
  getMyCoach,
  type UserProfile,
} from '../lib/users'
import { listMyWorkoutBlocks, type UserSummary, type WorkoutBlock } from '../lib/workouts'

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/** The trainee's home page: their coach and their workout blocks. */
export function TraineeHomePage() {
  const { profile } = useProfile()

  // undefined = still loading, null = no coach yet
  const [coach, setCoach] = useState<UserProfile | null | undefined>(undefined)
  const [coachError, setCoachError] = useState('')

  // A coach who asked to add this lifter by email (null = none).
  const [request, setRequest] = useState<UserSummary | null>(null)
  const [answering, setAnswering] = useState(false)
  const [requestError, setRequestError] = useState('')

  // null = still loading
  const [blocks, setBlocks] = useState<WorkoutBlock[] | null>(null)
  const [blocksError, setBlocksError] = useState('')

  // Load the coach and the workout blocks at the same time when the page opens.
  useEffect(() => {
    getMyCoach()
      .then((c) => {
        setCoach(c)
        // No coach yet? See if one has asked to add them.
        if (c === null) return getCoachRequest().then(setRequest)
      })
      .catch((err: unknown) => setCoachError(errorMessage(err)))
    listMyWorkoutBlocks()
      .then(setBlocks)
      .catch((err: unknown) => setBlocksError(errorMessage(err)))
  }, [])

  /** Accept: the coach becomes theirs. Decline: the request goes away. */
  async function answerRequest(accept: boolean) {
    setRequestError('')
    setAnswering(true)
    try {
      if (accept) {
        setCoach(await acceptCoachRequest())
      } else {
        await declineCoachRequest()
      }
      setRequest(null)
    } catch (err) {
      setRequestError(errorMessage(err))
    } finally {
      setAnswering(false)
    }
  }

  return (
    <div className="app-page">
      <AppHeader />

      <main className="app-main">
        <h2>Welcome back, {profile.displayName}</h2>

        <section>
          <h3>Your coach</h3>
          {coachError && <p className="error">Could not load your coach: {coachError}</p>}
          {!coachError && coach === undefined && <p className="muted">Loading your coach…</p>}
          {coach && (
            <Link to={`/users/${coach.uid}`} className="coach-panel tile-link">
              <Avatar name={coach.displayName} photoUrl={coach.photoUrl} size="large" />
              <div>
                <strong>{coach.displayName}</strong>
                <span className="muted">{coach.email}</span>
                {coach.location && <span className="muted">📍 {coach.location}</span>}
              </div>
              <span className="view-profile">View profile ›</span>
            </Link>
          )}
          {coach === null && request && (
            <div className="coach-request">
              <Avatar name={request.displayName} photoUrl={request.photoUrl} size="large" />
              <div>
                <p>
                  <strong>{request.displayName}</strong> wants to add you as their lifter. They'll be able to see
                  your profile and training log and plan your workouts.
                </p>
                <div className="coach-request-actions">
                  <button type="button" disabled={answering} onClick={() => void answerRequest(true)}>
                    Accept
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={answering}
                    onClick={() => void answerRequest(false)}
                  >
                    Decline
                  </button>
                </div>
                {requestError && (
                  <p role="alert" className="error">
                    {requestError}
                  </p>
                )}
              </div>
            </div>
          )}
          {coach === null && !request && (
            <p className="muted">
              You don't have a coach yet. Ask your coach for an invite link, or to send a request to your email:{' '}
              <strong className="highlight">{profile.email}</strong>
            </p>
          )}
        </section>

        <section>
          <h3>Your progress</h3>
          <Link to="/progress" className="progress-link tile-link">
            <span>📈 Best lifts, estimated 1RM, weekly volume and planned vs done</span>
            <span className="view-profile">View progress ›</span>
          </Link>
        </section>

        <section>
          <h3>Workout blocks</h3>
          {blocksError && <p className="error">Could not load your workout blocks: {blocksError}</p>}
          {!blocksError && blocks === null && <p className="muted">Loading workout blocks…</p>}
          {blocks?.length === 0 && (
            <p className="muted">Your coach hasn't assigned any workout blocks yet.</p>
          )}
          {blocks && blocks.length > 0 && (
            <div className="workout-grid">
              {blocks.map((block) => (
                <WorkoutBlockTile key={block.id} block={block} />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
