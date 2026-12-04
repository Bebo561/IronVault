import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { StatusBadge } from '../components/StatusBadge'
import { formatDate, formatDateRange, plural } from '../lib/dates'
import { getBlockDetail, type BlockDetail } from '../lib/workouts'

/** A workout block: its details and a tile for each week. */
export function BlockPage() {
  const { blockId = '' } = useParams()
  const [detail, setDetail] = useState<BlockDetail | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getBlockDetail(blockId)
      .then(setDetail)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)))
  }, [blockId])

  return (
    <div className="app-page">
      <AppHeader />
      <main className="app-main">
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: detail?.block.title ?? 'Block' }]} />

        {error && <p className="error">Could not load this block: {error}</p>}
        {!error && !detail && <p className="muted">Loading…</p>}

        {detail && (
          <>
            <div className="page-title-row">
              <h2>{detail.block.title}</h2>
              <StatusBadge status={detail.block.status} />
            </div>
            {detail.block.description && <p className="muted">{detail.block.description}</p>}
            <p className="block-facts">
              {plural(detail.block.weeks, 'week')} · {detail.block.daysPerWeek || 7} days/week ·{' '}
              {formatDate(detail.weeks[0]?.startDate ?? detail.block.startDate)} –{' '}
              {formatDate(detail.weeks.at(-1)?.endDate ?? detail.block.startDate)}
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
                  <span className="tile-stats">
                    <span>{plural(week.videoCount, 'video')}</span>
                    <span>
                      {week.daysLogged}/{detail.block.daysPerWeek || 7} days logged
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
