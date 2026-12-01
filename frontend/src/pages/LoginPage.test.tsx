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

    expect(auth.signInWithEmail).toHaveBeenCalledWith('a@b.com', 'secret123')
  })

  it('switches to sign-up mode', async () => {
    const auth = mockAuth()
    renderWithAuth(<LoginPage />, { auth, route: '/login' })

    await userEvent.click(screen.getByRole('button', { name: 'Sign up' }))
    expect(screen.getByRole('heading', { name: 'Create account' })).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText(/email/i), 'new@b.com')
    await userEvent.type(screen.getByLabelText(/password/i), 'secret123')
    await userEvent.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(auth.signUpWithEmail).toHaveBeenCalledWith('new@b.com', 'secret123')
  })

  it('shows an error when sign-in fails', async () => {
    const auth = mockAuth({
      signInWithEmail: vi.fn().mockRejectedValue(new Error('Invalid credentials')),
    })
    renderWithAuth(<LoginPage />, { auth, route: '/login' })

    await userEvent.type(screen.getByLabelText(/email/i), 'a@b.com')
    await userEvent.type(screen.getByLabelText(/password/i), 'wrongpass')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid credentials')
  })

  it('signs in with Google', async () => {
    const auth = mockAuth()
    renderWithAuth(<LoginPage />, { auth, route: '/login' })

    await userEvent.click(screen.getByRole('button', { name: /continue with google/i }))
    expect(auth.signInWithGoogle).toHaveBeenCalled()
  })
})
