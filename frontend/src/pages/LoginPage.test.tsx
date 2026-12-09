import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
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

  it('links to forgot password', () => {
    renderWithAuth(<LoginPage />, { route: '/login' })
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute('href', '/forgot-password')
  })

  it('goes to the ?next= page after signing in', async () => {
    const auth = mockAuth()
    renderWithAuth(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/invite/:code" element={<p>invite page</p>} />
      </Routes>,
      { auth, route: '/login?next=%2Finvite%2Fabc' },
    )
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup?next=%2Finvite%2Fabc')

    await userEvent.type(screen.getByLabelText(/email/i), 'a@b.com')
    await userEvent.type(screen.getByLabelText(/password/i), 'secret123')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('invite page')).toBeInTheDocument()
  })
})
