import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setMyRole } from '../lib/users'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { ChooseRolePage } from './ChooseRolePage'

vi.mock('../lib/users', () => ({ setMyRole: vi.fn() }))

describe('ChooseRolePage', () => {
  beforeEach(() => {
    vi.mocked(setMyRole).mockReset()
  })

  it('disables Continue until a role is picked', () => {
    renderWithAuth(<ChooseRolePage />, { profile: makeProfile(), route: '/choose-role' })
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled()
  })

  it('saves the chosen role', async () => {
    const updated = makeProfile({ role: 'coach' })
    vi.mocked(setMyRole).mockResolvedValue(updated)
    const { setProfile } = renderWithAuth(<ChooseRolePage />, {
      profile: makeProfile(),
      route: '/choose-role',
    })

    await userEvent.click(screen.getByRole('button', { name: /i'm a coach/i }))
    expect(screen.getByRole('button', { name: /i'm a coach/i })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    expect(setMyRole).toHaveBeenCalledWith('coach')
    expect(setProfile).toHaveBeenCalledWith(updated)
  })

  it('shows an error if saving fails', async () => {
    vi.mocked(setMyRole).mockRejectedValue(new Error('role has already been chosen'))
    renderWithAuth(<ChooseRolePage />, { profile: makeProfile(), route: '/choose-role' })

    await userEvent.click(screen.getByRole('button', { name: /i'm a trainee/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('role has already been chosen')
  })
})
