import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { mockAuth, renderWithAuth } from '../test/renderWithAuth'
import { LoginPage } from './LoginPage'

describe('LoginPage', () => {
  it('signs in with email and password', async () => {
    const auth = mockAuth()
    renderWithAuth(<LoginPage />, { auth, route: '/login' })

    await userEvent.type(screen.getByLabelText(/email/i), 'a@b.com')
    await userEvent.type(screen.getByLabelText(/password/i), 'secret123')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(auth.login).toHaveBeenCalledWith('a@b.com', 'secret123')
  })

  it('shows a friendly error when Firebase rejects the login', async () => {
    const auth = mockAuth({
      login: vi.fn().mockRejectedValue({ code: 'auth/invalid-credential' }),
    })
    renderWithAuth(<LoginPage />, { auth, route: '/login' })

    await userEvent.type(screen.getByLabelText(/email/i), 'a@b.com')
    await userEvent.type(screen.getByLabelText(/password/i), 'wrongpass')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.')
  })

  it('signs in with Google', async () => {
    const auth = mockAuth()
    renderWithAuth(<LoginPage />, { auth, route: '/login' })

    await userEvent.click(screen.getByRole('button', { name: /continue with google/i }))
    expect(auth.loginWithGoogle).toHaveBeenCalled()
  })

  it('links to the sign up page', () => {
    renderWithAuth(<LoginPage />, { route: '/login' })
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup')
  })
})
