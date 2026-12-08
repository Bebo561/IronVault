import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getProgress, type LiftBest, type Progress } from '../lib/progress'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { ProgressPage } from './ProgressPage'

// The page's API call is faked, and the charts are swapped for simple stand-ins
// (Recharts needs a real browser to measure sizes). ProgressCharts.test.tsx
// checks the real charts.
vi.mock('../lib/progress', () => ({ getProgress: vi.fn() }))
vi.mock('../components/ProgressCharts', () => ({
  E1rmChart: ({ lift }: { lift: { name: string; points: unknown[] } }) => (
    <div data-testid="e1rm-chart">
      {lift.name}: {lift.points.length} points
    </div>
  ),
  VolumeChart: () => <div data-testid="volume-chart" />,
  PlannedVsDoneChart: () => <div data-testid="planned-chart" />,
}))

function best(lift: LiftBest['lift'], overrides: Partial<LiftBest> = {}): LiftBest {
  return { lift, profile: 0, heaviest: 0, heaviestReps: 0, heaviestDate: '', blockId: '', week: 0, day: 0, bestE1rm: 0, ...overrides }
}

const point = { date: '2027-01-04T00:00:00Z', e1rm: 165, weight: 150, reps: 3, blockId: 'b1', week: 1, day: 1 }

const progress: Progress = {
  trainee: { uid: 'user-123', displayName: 'Ada' },
  units: 'kg',
  lifts: [
    { name: 'Squat', points: [point, { ...point, date: '2027-01-11T00:00:00Z' }] },
    { name: 'Leg press', points: [point] },
  ],
  bests: [
    best('squat', { profile: 145, heaviest: 150, heaviestReps: 3, heaviestDate: '2027-01-04T00:00:00Z', blockId: 'b1', week: 1, day: 1, bestE1rm: 165 }),
    best('bench', { profile: 100 }),
    best('deadlift'),
  ],
  weeklyVolume: [{ weekStart: '2027-01-04T00:00:00Z', volume: 4500 }],
  plannedVsDone: [{ blockId: 'b1', blockTitle: 'Strength', week: 1, planned: 4, done: 3 }],
}

const empty: Progress = { ...progress, lifts: [], weeklyVolume: [], plannedVsDone: [], bests: [best('squat'), best('bench'), best('deadlift')] }

function renderAt(route: string, role: 'coach' | 'trainee') {
  return renderWithAuth(
    <Routes>
      <Route path="/progress" element={<ProgressPage />} />
      <Route path="/trainees/:traineeId/progress" element={<ProgressPage />} />
    </Routes>,
    { profile: makeProfile({ uid: role === 'coach' ? 'coach-1' : 'user-123', role }), route },
  )
}

describe('ProgressPage', () => {
  beforeEach(() => {
    vi.mocked(getProgress).mockResolvedValue(progress)
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('shows the lifter their own best lifts and charts', async () => {
    renderAt('/progress', 'trainee')

    expect(await screen.findByRole('heading', { name: 'Your progress' })).toBeInTheDocument()
    expect(getProgress).toHaveBeenCalledWith('user-123')

    const squat = screen.getByRole('article', { name: 'Best squat' })
    expect(within(squat).getByText('150 kg')).toBeInTheDocument()
    expect(within(squat).getByRole('link', { name: /150 kg × 3 on Jan 4, 2027/ })).toHaveAttribute(
      'href',
      '/blocks/b1/weeks/1/days/1',
    )
    expect(within(squat).getByText('Best e1RM: 165 kg')).toBeInTheDocument()

    // Bench has only a profile best; deadlift has nothing.
    const bench = screen.getByRole('article', { name: 'Best bench' })
    expect(within(bench).getByText('100 kg')).toBeInTheDocument()
    expect(within(bench).getByText('Not logged yet')).toBeInTheDocument()
    expect(within(screen.getByRole('article', { name: 'Best deadlift' })).getByText('—')).toBeInTheDocument()

    expect(screen.getByTestId('e1rm-chart')).toHaveTextContent('Squat: 2 points')
    expect(screen.getByTestId('volume-chart')).toBeInTheDocument()
    expect(screen.getByTestId('planned-chart')).toBeInTheDocument()
  })

  it('switches the e1RM chart to another lift', async () => {
    const user = userEvent.setup()
    renderAt('/progress', 'trainee')

    await user.selectOptions(await screen.findByLabelText('Lift'), 'Leg press')
    expect(screen.getByTestId('e1rm-chart')).toHaveTextContent('Leg press: 1 points')
  })

  it('shows a coach their lifter’s progress', async () => {
    renderAt('/trainees/user-123/progress', 'coach')

    expect(await screen.findByRole('heading', { name: 'Ada’s progress' })).toBeInTheDocument()
    expect(getProgress).toHaveBeenCalledWith('user-123')
    expect(screen.getByRole('link', { name: 'Ada' })).toHaveAttribute('href', '/trainees/user-123')
  })

  it('shows an empty state with no logged sets', async () => {
    vi.mocked(getProgress).mockResolvedValue(empty)
    renderAt('/progress', 'trainee')

    expect(await screen.findByText(/no logged sets yet/i)).toBeInTheDocument()
    expect(screen.queryByTestId('e1rm-chart')).not.toBeInTheDocument()
    expect(screen.queryByTestId('volume-chart')).not.toBeInTheDocument()
  })

  it('shows an error if loading fails', async () => {
    vi.mocked(getProgress).mockRejectedValue(new Error('progress not found'))
    renderAt('/progress', 'trainee')
    expect(await screen.findByText('Could not load progress: progress not found')).toBeInTheDocument()
  })
})
