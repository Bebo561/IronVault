import { useEffect, useState, type FormEvent } from 'react'
import { AppHeader } from '../components/AppHeader'
import { LifterTile } from '../components/LifterTile'
import { useProfile } from '../contexts/profile'
import { addTrainee, listTrainees, type UserProfile } from '../lib/users'

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function sortByName(users: UserProfile[]): UserProfile[] {
  return [...users].sort((a, b) => a.displayName.localeCompare(b.displayName))
}

/** The coach's home page: a tile for each lifter, plus a form to add more. */
export function CoachHomePage() {
  const { profile } = useProfile()

  const [lifters, setLifters] = useState<UserProfile[] | null>(null) // null = still loading
  const [loadError, setLoadError] = useState('')

  const [email, setEmail] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')

  // Load the lifters when the page opens.
  useEffect(() => {
    listTrainees()
      .then(setLifters)
      .catch((err: unknown) => setLoadError(errorMessage(err)))
  }, [])

  async function handleAdd(e: FormEvent) {
    e.preventDefault()
    setAddError('')
    setAdding(true)
    try {
      const lifter = await addTrainee(email.trim())
      setLifters((current) => sortByName([...(current ?? []), lifter]))
      setEmail('')
    } catch (err) {
      setAddError(errorMessage(err))
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="app-page">
      <AppHeader />

      <main className="app-main">
        <h2>Welcome back, {profile.displayName}</h2>

        <section>
          <h3>Your lifters</h3>
          {loadError && <p className="error">Could not load your lifters: {loadError}</p>}
          {!loadError && lifters === null && <p className="muted">Loading lifters…</p>}
          {lifters?.length === 0 && (
            <p className="muted">You don't have any lifters yet. Add one with their email below.</p>
          )}
          {lifters && lifters.length > 0 && (
            <div className="lifter-grid">
              {lifters.map((lifter) => (
                <LifterTile key={lifter.uid} lifter={lifter} />
              ))}
            </div>
          )}
        </section>

        <section>
          <h3>Add a lifter</h3>
          <form className="add-form" onSubmit={handleAdd}>
            <input
              type="email"
              aria-label="Lifter email"
              placeholder="lifter@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <button type="submit" disabled={adding}>
              {adding ? 'Adding…' : 'Add'}
            </button>
          </form>
          <p className="muted small-text">They must sign up and choose "Trainee" first.</p>
          {addError && (
            <p role="alert" className="error">
              {addError}
            </p>
          )}
        </section>
      </main>
    </div>
  )
}
