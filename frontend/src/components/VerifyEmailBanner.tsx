import { useState } from 'react'
import { useAuth } from '../contexts/auth'
import { getAuthErrorMessage } from '../lib/authErrors'

/**
 * A reminder at the top of every signed-in page until the user clicks the
 * link in their verification email. It doesn't block anything.
 *
 * Firebase's own page handles the link, so after clicking it the user comes
 * back and presses "I've verified" (or just reloads).
 */
export function VerifyEmailBanner() {
  const { user, emailVerified, resendVerification, refreshVerification } = useAuth()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  if (!user || emailVerified) return null

  async function run(action: () => Promise<void>, done: string) {
    setBusy(true)
    setMessage('')
    try {
      await action()
      setMessage(done)
    } catch (err) {
      setMessage(getAuthErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="verify-banner" role="region" aria-label="Verify your email">
      <p>
        Please verify your email (<strong>{user.email}</strong>). Check your inbox for the link.
      </p>
      <div className="verify-actions">
        <button
          type="button"
          className="secondary small"
          disabled={busy}
          onClick={() => void run(resendVerification, 'Sent! Check your inbox.')}
        >
          Resend email
        </button>
        <button
          type="button"
          className="secondary small"
          disabled={busy}
          // If it worked, the banner disappears; otherwise say so.
          onClick={() => void run(refreshVerification, 'Not verified yet. Click the link in the email first.')}
        >
          I've verified
        </button>
      </div>
      {message && (
        <p role="status" className="verify-message">
          {message}
        </p>
      )}
    </div>
  )
}
