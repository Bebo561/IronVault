import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { Avatar } from '../components/Avatar'
import { BlockFormPanel } from '../components/BlockFormPanel'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { ProfileDetails } from '../components/ProfileDetails'
import { WorkoutBlockTile } from '../components/WorkoutBlockTile'
import { createBlock, getTraineeOverview, type BlockForm, type TraineeOverview } from '../lib/coach'
import { removeTrainee } from '../lib/users'

/** Newest start date first, the same order the backend uses. */
function sortNewestFirst<T extends { startDate: string }>(blocks: T[]): T[] {
  return [...blocks].sort((a, b) => b.startDate.localeCompare(a.startDate))
}

/** A coach's view of one lifter: their workout blocks and a New block button. */
export function LifterPage() {
  const { traineeId = '' } = useParams()
  const navigate = useNavigate()

  const [overview, setOverview] = useState<TraineeOverview | null>(null)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [removeError, setRemoveError] = useState('')

  useEffect(() => {
    getTraineeOverview(traineeId)
      .then(setOverview)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)))
  }, [traineeId])

  async function handleCreate(form: BlockForm) {
    const block = await createBlock(traineeId, form)
    setOverview((current) => current && { ...current, blocks: sortNewestFirst([...current.blocks, block]) })
    setCreating(false)
  }

  async function handleRemove() {
    if (!overview) return
    const name = overview.trainee.displayName
    if (!window.confirm(`Remove ${name} from your lifters? Their account and training log stay.`)) return
    setRemoveError('')
    try {
      await removeTrainee(traineeId)
      navigate('/')
    } catch (err) {
      setRemoveError(err instanceof Error ? err.message : 'Could not remove the lifter')
    }
  }

  const lifter = overview?.trainee

  return (
    <div className="app-page">
      <AppHeader />
      <main className="app-main">
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: lifter?.displayName ?? 'Lifter' }]} />

        {error && <p className="error">Could not load this lifter: {error}</p>}
        {!error && !overview && <p className="muted">Loading…</p>}

        {overview && lifter && (
          <>
            <div className="lifter-header">
              <Avatar name={lifter.displayName} photoUrl={lifter.photoUrl} size="large" />
              <div>
                <h2>{lifter.displayName}</h2>
                <span className="muted">{lifter.email}</span>
              </div>
              <Link to={`/trainees/${traineeId}/progress`} className="button-link">
                View progress
              </Link>
              <button type="button" className="danger small" onClick={() => void handleRemove()}>
                Remove lifter
              </button>
            </div>
            {removeError && (
              <p role="alert" className="error">
                {removeError}
              </p>
            )}

            <section className="about-panel" aria-label={`About ${lifter.displayName}`}>
              <h3>About</h3>
              <ProfileDetails profile={lifter} />
            </section>

            <div className="page-title-row spread">
              <h3>Workout blocks</h3>
              {!creating && (
                <button type="button" className="upload-button" onClick={() => setCreating(true)}>
                  ＋ New block
                </button>
              )}
            </div>

            {creating && (
              <BlockFormPanel submitLabel="Create block" onSubmit={handleCreate} onCancel={() => setCreating(false)} />
            )}

            {overview.blocks.length === 0 ? (
              <p className="muted">No workout blocks yet. Create the first one!</p>
            ) : (
              <div className="workout-grid">
                {overview.blocks.map((block) => (
                  <WorkoutBlockTile key={block.id} block={block} />
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  )
}
