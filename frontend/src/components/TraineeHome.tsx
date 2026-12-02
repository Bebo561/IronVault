import { useEffect, useState } from 'react'
import { getMyCoach, type UserProfile } from '../lib/users'

/** The trainee's home screen: the coach they train under. */
export function TraineeHome({ email }: { email: string }) {
  // undefined = still loading, null = no coach yet
  const [coach, setCoach] = useState<UserProfile | null | undefined>(undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    getMyCoach()
      .then(setCoach)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)))
  }, [])

  if (error) {
    return <p className="error">Could not load your coach: {error}</p>
  }
  if (coach === undefined) {
    return <p className="muted">Loading your coach…</p>
  }

  return (
    <section>
      <h3>Your coach</h3>
      {coach ? (
        <div className="coach-card">
          <strong>{coach.displayName}</strong>
          <span className="muted">{coach.email}</span>
        </div>
      ) : (
        <p className="muted">
          You don't have a coach yet. Ask your coach to add you using your email:{' '}
          <strong className="highlight">{email}</strong>
        </p>
      )}
    </section>
  )
}
