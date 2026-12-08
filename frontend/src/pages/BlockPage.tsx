import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { BlockFormPanel } from '../components/BlockFormPanel'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { StatusBadge } from '../components/StatusBadge'
import { useProfile } from '../contexts/profile'
import { startCrumbs } from '../lib/breadcrumbs'
import { deleteBlock, updateBlock, type BlockForm } from '../lib/coach'
import { formatDate, formatDateRange, plural, toDateInputValue } from '../lib/dates'
import { getBlockDetail, type BlockDetail } from '../lib/workouts'

/**
 * A workout block: its details and a tile for each week.
 * The lifter's coach also gets Edit and Delete buttons.
 */
export function BlockPage() {
  const { profile } = useProfile()
  const isCoach = profile.role === 'coach'
  const navigate = useNavigate()
  const { blockId = '' } = useParams()

  const [detail, setDetail] = useState<BlockDetail | null>(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  useEffect(() => {
    getBlockDetail(blockId)
      .then(setDetail)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)))
  }, [blockId])

  async function handleSave(form: BlockForm) {
    await updateBlock(blockId, form)
    // Reload, because the weeks and their dates may have changed.
    setDetail(await getBlockDetail(blockId))
    setEditing(false)
  }

  async function handleDelete() {
    if (!detail) return
    const sure = window.confirm(
      `Delete "${detail.block.title}"? This deletes all videos, notes and comments in it, and can't be undone.`,
    )
    if (!sure) return
    setDeleteError('')
    setDeleting(true)
    try {
      await deleteBlock(blockId)
      navigate(`/trainees/${detail.trainee.uid}`)
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete the block')
      setDeleting(false)
    }
  }

  const block = detail?.block

  return (
    <div className="app-page">
      <AppHeader />
      <main className="app-main">
        <Breadcrumbs items={[...startCrumbs(profile.role, detail?.trainee), { label: block?.title ?? 'Block' }]} />

        {error && <p className="error">Could not load this block: {error}</p>}
        {!error && !detail && <p className="muted">Loading…</p>}

        {detail && block && (
          <>
            <div className="page-title-row spread">
              <div className="page-title-row">
                <h2>{block.title}</h2>
                <StatusBadge status={block.status} />
              </div>
              {isCoach && !editing && (
                <div className="button-row">
                  <button type="button" className="secondary small" onClick={() => setEditing(true)}>
                    Edit block
                  </button>
                  <button
                    type="button"
                    className="danger small"
                    onClick={() => void handleDelete()}
                    disabled={deleting}
                  >
                    {deleting ? 'Deleting…' : 'Delete block'}
                  </button>
                </div>
              )}
            </div>
            {deleteError && (
              <p role="alert" className="error">
                {deleteError}
              </p>
            )}

            {editing && (
              <BlockFormPanel
                initial={{
                  title: block.title,
                  description: block.description,
                  startDate: toDateInputValue(block.startDate),
                  weeks: block.weeks,
                  daysPerWeek: block.daysPerWeek || 7,
                }}
                submitLabel="Save changes"
                onSubmit={handleSave}
                onCancel={() => setEditing(false)}
              />
            )}

            {block.description && <p className="muted">{block.description}</p>}
            <p className="block-facts">
              {plural(block.weeks, 'week')} · {block.daysPerWeek || 7} days/week ·{' '}
              {formatDate(detail.weeks[0]?.startDate ?? block.startDate)} –{' '}
              {formatDate(detail.weeks.at(-1)?.endDate ?? block.startDate)}
            </p>

            <h3>Weeks</h3>
            <div className="tile-grid">
              {detail.weeks.map((week) => (
                <Link
                  key={week.week}
                  to={`/blocks/${blockId}/weeks/${week.week}`}
                  className={`small-tile tile-link ${week.isCurrent ? 'current' : ''}`}
                >
                  <div className="small-tile-top">
                    <strong>Week {week.week}</strong>
                    {week.isCurrent && <span className="current-badge">This week</span>}
                  </div>
                  <span className="muted">{formatDateRange(week.startDate, week.endDate)}</span>
                  {week.exercisesPlanned > 0 && (
                    <span className="small-text">
                      {week.exercisesDone}/{week.exercisesPlanned} exercises done
                    </span>
                  )}
                  <span className="tile-stats">
                    <span>{plural(week.videoCount, 'video')}</span>
                    <span>
                      {week.daysLogged}/{block.daysPerWeek || 7} days logged
                    </span>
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
