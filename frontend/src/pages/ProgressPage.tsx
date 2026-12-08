import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { E1rmChart, PlannedVsDoneChart, VolumeChart } from '../components/ProgressCharts'
import { useProfile } from '../contexts/profile'
import { startCrumbs } from '../lib/breadcrumbs'
import { formatDate } from '../lib/dates'
import { formatNumber, LIFT_NAMES } from '../lib/exerciseFormat'
import { getProgress, type LiftBest, type Progress } from '../lib/progress'
import type { Units } from '../lib/users'

/**
 * A lifter's progress: best lifts, estimated 1-rep max over time, weekly
 * volume and planned vs done.
 *
 * Two routes use this page:
 *   /progress                       the signed-in lifter's own progress
 *   /trainees/:traineeId/progress   a coach looking at one of their lifters
 */
export function ProgressPage() {
  const { profile } = useProfile()
  const { traineeId } = useParams()
  const uid = traineeId ?? profile.uid

  const [progress, setProgress] = useState<Progress | null>(null)
  const [error, setError] = useState('')
  // Which lift the e1RM chart shows (its name). "" means the first one.
  const [liftName, setLiftName] = useState('')

  useEffect(() => {
    getProgress(uid)
      .then(setProgress)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)))
  }, [uid])

  const selectedLift = progress?.lifts.find((l) => l.name === liftName) ?? progress?.lifts[0]
  const isCoach = profile.role === 'coach'
  const hasLogs = (progress?.weeklyVolume.length ?? 0) > 0

  return (
    <div className="app-page">
      <AppHeader />
      <main className="app-main">
        <Breadcrumbs items={[...startCrumbs(profile.role, progress?.trainee), { label: 'Progress' }]} />

        {error && <p className="error">Could not load progress: {error}</p>}
        {!error && !progress && <p className="muted">Loading…</p>}

        {progress && (
          <>
            <h2>{isCoach ? `${progress.trainee.displayName}’s progress` : 'Your progress'}</h2>

            <h3>Best lifts</h3>
            <div className="pr-grid">
              {progress.bests.map((best) => (
                <BestCard key={best.lift} best={best} units={progress.units} />
              ))}
            </div>

            {!hasLogs && (
              <p className="muted">
                {isCoach
                  ? 'No logged sets yet. Charts appear once your lifter ticks Done on their sets.'
                  : 'No logged sets yet. Tick Done on your sets and they’ll show up here.'}
              </p>
            )}

            {selectedLift && (
              <section className="chart-section" aria-label="Estimated 1RM">
                <h3>Estimated 1RM</h3>
                <div className="chart-card">
                  <label>
                    Lift
                    <select value={selectedLift.name} onChange={(e) => setLiftName(e.target.value)}>
                      {progress.lifts.map((l) => (
                        <option key={l.name} value={l.name}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <E1rmChart lift={selectedLift} units={progress.units} />
                  <p className="muted small-text">
                    The best set of each training day, as an estimated 1-rep max: weight × (1 + reps ÷ 30).
                  </p>
                </div>
              </section>
            )}

            {hasLogs && (
              <section className="chart-section" aria-label="Weekly volume">
                <h3>Weekly volume</h3>
                <div className="chart-card">
                  <VolumeChart points={progress.weeklyVolume} units={progress.units} />
                  <p className="muted small-text">Weight × reps of every finished set, Monday to Sunday.</p>
                </div>
              </section>
            )}

            {progress.plannedVsDone.length > 0 && (
              <section className="chart-section" aria-label="Planned vs done">
                <h3>Planned vs done</h3>
                <div className="chart-card">
                  <PlannedVsDoneChart weeks={progress.plannedVsDone} />
                  <p className="muted small-text">
                    Exercises your coach planned each week, and how many have at least one finished set.
                  </p>
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  )
}

/** One "best lift" card: the heaviest set logged, and the best on the profile. */
function BestCard({ best, units }: { best: LiftBest; units: Units }) {
  const name = LIFT_NAMES[best.lift]
  // Show the bigger of the profile best and the training log's best.
  const top = Math.max(best.heaviest, best.profile)

  return (
    <article className="pr-card" aria-label={`Best ${name.toLowerCase()}`}>
      <h4>{name}</h4>
      <span className="pr-weight">{top > 0 ? `${formatNumber(top)} ${units}` : '—'}</span>
      {best.heaviest > 0 ? (
        <Link to={`/blocks/${best.blockId}/weeks/${best.week}/days/${best.day}`}>
          {formatNumber(best.heaviest)} {units} × {best.heaviestReps} on {formatDate(best.heaviestDate)}
        </Link>
      ) : (
        <span className="muted">Not logged yet</span>
      )}
      {best.bestE1rm > 0 && (
        <span className="muted">
          Best e1RM: {formatNumber(best.bestE1rm)} {units}
        </span>
      )}
    </article>
  )
}
