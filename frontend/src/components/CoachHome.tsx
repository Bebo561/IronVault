import { useEffect, useState, type FormEvent } from 'react'
import { addTrainee, listTrainees, removeTrainee, type UserProfile } from '../lib/users'

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong'
}

function sortByName(users: UserProfile[]): UserProfile[] {
  return [...users].sort((a, b) => a.displayName.localeCompare(b.displayName))
}

/** The coach's home screen: their trainees, plus a form to add more. */
export function CoachHome() {
  const [trainees, setTrainees] = useState<UserProfile[] | null>(null) // null = still loading
  const [error, setError] = useState('')

  const [email, setEmail] = useState('')
  const [adding, setAdding] = useState(false)

  // Load the trainee list when the page opens.
  useEffect(() => {
    listTrainees()
      .then(setTrainees)
      .catch((err: unknown) => setError(errorMessage(err)))
  }, [])

  async function handleAdd(e: FormEvent) {
    e.preventDefault()
    setError('')
    setAdding(true)
    try {
      const trainee = await addTrainee(email.trim())
      setTrainees((current) => sortByName([...(current ?? []), trainee]))
      setEmail('')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setAdding(false)
    }
  }

  async function handleRemove(trainee: UserProfile) {
    if (!window.confirm(`Remove ${trainee.displayName} from your trainees?`)) return
    setError('')
    try {
      await removeTrainee(trainee.uid)
      setTrainees((current) => (current ?? []).filter((t) => t.uid !== trainee.uid))
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <section>
      <h3>Add a trainee</h3>
      <form className="add-form" onSubmit={handleAdd}>
        <input
          type="email"
          aria-label="Trainee email"
          placeholder="trainee@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <button type="submit" disabled={adding}>
          {adding ? 'Adding…' : 'Add'}
        </button>
      </form>
      <p className="muted small-text">The trainee must sign up and choose "Trainee" first.</p>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <h3>Your trainees</h3>
      {trainees === null && !error && <p className="muted">Loading trainees…</p>}
      {trainees?.length === 0 && <p className="muted">You don't have any trainees yet.</p>}
      {trainees && trainees.length > 0 && (
        <ul className="trainee-list">
          {trainees.map((trainee) => (
            <li key={trainee.uid}>
              <div>
                <strong>{trainee.displayName}</strong>
                <span className="muted">{trainee.email}</span>
              </div>
              <button
                type="button"
                className="danger small"
                aria-label={`Remove ${trainee.displayName}`}
                onClick={() => void handleRemove(trainee)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
