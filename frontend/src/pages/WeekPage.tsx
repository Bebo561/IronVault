import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { CopyWeekPanel } from '../components/CopyWeekPanel'
import { useProfile } from '../contexts/profile'
import { startCrumbs } from '../lib/breadcrumbs'
import { formatDateRange, plural } from '../lib/dates'
import { getWeekDetail, type WeekDetail } from '../lib/workouts'

/**
 * One week of a block: a tile for each training day. Coaches can also copy
 * this week's program into other weeks.
 */
export function WeekPage() {
  const { profile } = useProfile()
  const { blockId = '', week: weekParam = '' } = useParams()
  const week = Number(weekParam)
  const [detail, setDetail] = useState<WeekDetail | null>(null)
  const [error, setError] = useState('')
  const [showCopy, setShowCopy] = useState(false)

  useEffect(() => {
    getWeekDetail(blockId, week)
      .then(setDetail)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)))
  }, [blockId, week])

  const isCoach = profile.role === 'coach'
  const hasProgram = detail?.days.some((d) => d.exercisesPlanned > 0) ?? false

  return (
    <div className="app-page">
      <AppHeader />
      <main className="app-main">
        <Breadcrumbs
          items={[
            ...startCrumbs(profile.role, detail?.trainee),
            { label: detail?.block.title ?? 'Block', to: `/blocks/${blockId}` },
            { label: `Week ${week}` },
          ]}
        />

        {error && <p className="error">Could not load this week: {error}</p>}
        {!error && !detail && <p className="muted">Loading…</p>}

        {detail && (
          <>
            <div className="page-title-row spread">
              <div>
                <h2>Week {detail.week}</h2>
                <p className="muted">{formatDateRange(detail.startDate, detail.endDate)}</p>
              </div>
              {isCoach && hasProgram && detail.block.weeks > 1 && !showCopy && (
                <button type="button" className="secondary small" onClick={() => setShowCopy(true)}>
                  Copy this week to…
                </button>
              )}
            </div>

            {showCopy && (
              <CopyWeekPanel
                blockId={blockId}
                week={week}
                totalWeeks={detail.block.weeks}
                onClose={() => setShowCopy(false)}
              />
            )}

            <h3>Training days</h3>
            <div className="tile-grid">
              {detail.days.map((day) => (
                <Link
                  key={day.day}
                  to={`/blocks/${blockId}/weeks/${week}/days/${day.day}`}
                  className="small-tile tile-link"
                >
                  <strong>Day {day.day}</strong>
                  {day.exercisesPlanned > 0 ? (
                    <span className={day.exercisesDone === day.exercisesPlanned ? 'done' : 'muted'}>
                      {day.exercisesDone}/{day.exercisesPlanned} exercises done
                    </span>
                  ) : (
                    <span className="muted">No program yet</span>
                  )}
                  <span className="tile-stats">
                    <span>{plural(day.videoCount, 'video')}</span>
                    {day.hasSummary ? (
                      <span className="done">✓ Notes added</span>
                    ) : (
                      <span className="muted">No notes yet</span>
                    )}
                  </span>
                </Link>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  )
}
