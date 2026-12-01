import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { mockAuth, renderWithAuth } from '../test/renderWithAuth'
import { SignupPage } from './SignupPage'

async function fillForm(password: string, confirm: string) {
  await userEvent.type(screen.getByLabelText(/display name/i), 'Ada')
  await userEvent.type(screen.getByLabelText(/email/i), 'ada@b.com')
  await userEvent.type(screen.getByLabelText(/^password$/i), password)
  await userEvent.type(screen.getByLabelText(/confirm password/i), confirm)
  await userEvent.click(screen.getByRole('button', { name: 'Sign up' }))
}

describe('SignupPage', () => {
  it('creates an account', async () => {
    const auth = mockAuth()
    renderWithAuth(<SignupPage />, { auth, route: '/signup' })

    await fillForm('secret123', 'secret123')

    expect(auth.signup).toHaveBeenCalledWith('Ada', 'ada@b.com', 'secret123')
  })

  it('stops when the passwords do not match', async () => {
    const auth = mockAuth()
    renderWithAuth(<SignupPage />, { auth, route: '/signup' })

    await fillForm('secret123', 'different')

    expect(screen.getByRole('alert')).toHaveTextContent('Passwords do not match.')
    expect(auth.signup).not.toHaveBeenCalled()
  })

  it('shows a friendly error when the email is taken', async () => {
    const auth = mockAuth({
      signup: vi.fn().mockRejectedValue({ code: 'auth/email-already-in-use' }),
    })
    renderWithAuth(<SignupPage />, { auth, route: '/signup' })

    await fillForm('secret123', 'secret123')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An account with this email already exists.',
    )
  })

  it('links to the login page', () => {
    renderWithAuth(<SignupPage />, { route: '/signup' })
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
  })
})
