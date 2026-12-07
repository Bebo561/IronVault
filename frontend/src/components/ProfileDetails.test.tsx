import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { makeProfile } from '../test/renderWithAuth'
import { ProfileDetails } from './ProfileDetails'

describe('ProfileDetails', () => {
  it("shows a trainee's bio, stats and lifts with units, leaving out blanks", () => {
    render(
      <ProfileDetails
        profile={makeProfile({ role: 'trainee', bio: 'Powerlifter', units: 'lb', height: 70, bodyWeight: 198, bestSquat: 405 })}
      />,
    )
    expect(screen.getByText('Powerlifter')).toBeInTheDocument()
    const stats = screen.getByRole('region', { name: 'Body stats' })
    expect(within(stats).getByText('70 in')).toBeInTheDocument()
    expect(within(stats).getByText('198 lb')).toBeInTheDocument()
    expect(within(stats).queryByText('Weight class')).not.toBeInTheDocument()
    const lifts = screen.getByRole('region', { name: 'Best lifts' })
    expect(within(lifts).getByText('405 lb')).toBeInTheDocument()
    expect(within(lifts).queryByText('Bench')).not.toBeInTheDocument()
  })

  it("shows a coach's location and certifications, never body stats", () => {
    render(<ProfileDetails profile={makeProfile({ role: 'coach', location: 'Online', certifications: 'NSCA-CSCS', bestSquat: 100 })} />)
    expect(screen.getByText('Online')).toBeInTheDocument()
    expect(screen.getByText('NSCA-CSCS')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Best lifts' })).not.toBeInTheDocument()
  })

  it('says when nothing is filled in', () => {
    render(<ProfileDetails profile={makeProfile({ role: 'trainee' })} />)
    expect(screen.getByText('No profile details yet.')).toBeInTheDocument()
  })
})
