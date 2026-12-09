import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { fakeUser, mockAuth, renderWithAuth } from '../test/renderWithAuth'
import { VerifyEmailBanner } from './VerifyEmailBanner'

describe('VerifyEmailBanner', () => {
  it('is hidden when the email is verified', () => {
    renderWithAuth(<VerifyEmailBanner />, { auth: mockAuth({ user: fakeUser, emailVerified: true }) })
    expect(screen.queryByText(/verify your email/i)).not.toBeInTheDocument()
  })

  it('is hidden when signed out', () => {
    renderWithAuth(<VerifyEmailBanner />, { auth: mockAuth({ user: null, emailVerified: false }) })
    expect(screen.queryByText(/verify your email/i)).not.toBeInTheDocument()
  })

  it('resends the email', async () => {
    const auth = mockAuth({ user: fakeUser, emailVerified: false })
    renderWithAuth(<VerifyEmailBanner />, { auth })

    expect(screen.getByText(/verify your email/i)).toHaveTextContent('test@ironvault.dev')
    await userEvent.click(screen.getByRole('button', { name: 'Resend email' }))
    expect(auth.resendVerification).toHaveBeenCalled()
    expect(await screen.findByRole('status')).toHaveTextContent('Sent!')
  })

  it('rechecks with Firebase', async () => {
    const auth = mockAuth({ user: fakeUser, emailVerified: false })
    renderWithAuth(<VerifyEmailBanner />, { auth })

    await userEvent.click(screen.getByRole('button', { name: "I've verified" }))
    expect(auth.refreshVerification).toHaveBeenCalled()
    // Still unverified in this fake, so it explains why the banner stayed.
    expect(await screen.findByRole('status')).toHaveTextContent('Not verified yet')
  })

  it('shows errors', async () => {
    const auth = mockAuth({
      user: fakeUser,
      emailVerified: false,
      resendVerification: vi.fn().mockRejectedValue({ code: 'auth/too-many-requests' }),
    })
    renderWithAuth(<VerifyEmailBanner />, { auth })

    await userEvent.click(screen.getByRole('button', { name: 'Resend email' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Too many attempts')
  })
})
