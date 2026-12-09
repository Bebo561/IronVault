import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { mockAuth, renderWithAuth } from '../test/renderWithAuth'
import { ForgotPasswordPage } from './ForgotPasswordPage'

async function submit(email: string) {
  await userEvent.type(screen.getByLabelText(/email/i), email)
  await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
}

describe('ForgotPasswordPage', () => {
  it('sends a reset email', async () => {
    const auth = mockAuth()
    renderWithAuth(<ForgotPasswordPage />, { auth, route: '/forgot-password' })
    await submit(' ada@x.com ')

    expect(auth.resetPassword).toHaveBeenCalledWith('ada@x.com')
    expect(await screen.findByRole('status')).toHaveTextContent('If an account exists for ada@x.com')
  })

  it("shows the same message when there's no such account", async () => {
    const auth = mockAuth({ resetPassword: vi.fn().mockRejectedValue({ code: 'auth/user-not-found' }) })
    renderWithAuth(<ForgotPasswordPage />, { auth, route: '/forgot-password' })
    await submit('nobody@x.com')

    expect(await screen.findByRole('status')).toHaveTextContent('If an account exists for nobody@x.com')
  })

  it('shows other errors', async () => {
    const auth = mockAuth({ resetPassword: vi.fn().mockRejectedValue({ code: 'auth/too-many-requests' }) })
    renderWithAuth(<ForgotPasswordPage />, { auth, route: '/forgot-password' })
    await submit('ada@x.com')

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts')
  })

  it('links back to sign in', () => {
    renderWithAuth(<ForgotPasswordPage />, { route: '/forgot-password' })
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login')
  })
})
