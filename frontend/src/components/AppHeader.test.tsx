import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { AppHeader } from './AppHeader'

describe('AppHeader', () => {
  it('shows the site name with "Vault" styled separately', () => {
    renderWithAuth(<AppHeader />, { profile: makeProfile({ role: 'trainee' }) })

    const title = screen.getByRole('link', { name: 'IronVault' })
    expect(title).toHaveAttribute('href', '/')
    expect(screen.getByText('Vault')).toHaveClass('accent')
  })

  it('has a profile button that goes to /profile', () => {
    renderWithAuth(<AppHeader />, { profile: makeProfile({ role: 'trainee' }) })
    expect(screen.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/profile')
  })
})
