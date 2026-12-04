import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { getBlockDetail } from '../lib/workouts'
import { testBlock } from '../test/trainingFixtures'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { BlockPage } from './BlockPage'

vi.mock('../lib/workouts', () => ({ getBlockDetail: vi.fn() }))

function renderPage() {
  return renderWithAuth(
    <Routes>
      <Route path="/blocks/:blockId" element={<BlockPage />} />
    </Routes>,
    { profile: makeProfile({ role: 'trainee' }), route: '/blocks/b1' },
  )
}

describe('BlockPage', () => {
  it('shows the block and a tile for each week', async () => {
    vi.mocked(getBlockDetail).mockResolvedValue({
      block: testBlock,
      weeks: [
        { week: 1, startDate: '2027-01-04T00:00:00Z', endDate: '2027-01-10T00:00:00Z', videoCount: 5, daysLogged: 4, isCurrent: false },
        { week: 2, startDate: '2027-01-11T00:00:00Z', endDate: '2027-01-17T00:00:00Z', videoCount: 1, daysLogged: 1, isCurrent: true },
        { week: 3, startDate: '2027-01-18T00:00:00Z', endDate: '2027-01-24T00:00:00Z', videoCount: 0, daysLogged: 0, isCurrent: false },
      ],
    })
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Strength Block' })).toBeInTheDocument()
    expect(getBlockDetail).toHaveBeenCalledWith('b1')
    expect(screen.getByText('Heavy triples')).toBeInTheDocument()
    expect(screen.getByText(/3 weeks · 4 days\/week/)).toBeInTheDocument()

    const week1 = screen.getByRole('link', { name: /Week 1/ })
    expect(week1).toHaveAttribute('href', '/blocks/b1/weeks/1')
    expect(week1).toHaveTextContent('5 videos')
    expect(week1).toHaveTextContent('4/4 days logged')

    const week2 = screen.getByRole('link', { name: /Week 2/ })
    expect(week2).toHaveClass('current')
    expect(week2).toHaveTextContent('This week')
    expect(week2).toHaveTextContent('1 video')
    expect(screen.getByRole('link', { name: /Week 3/ })).not.toHaveClass('current')
  })

  it('shows an error if the block cannot be loaded', async () => {
    vi.mocked(getBlockDetail).mockRejectedValue(new Error('workout block not found'))
    renderPage()
    expect(await screen.findByText(/workout block not found/)).toBeInTheDocument()
  })
})
