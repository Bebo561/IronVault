import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/auth'
import { getAuthErrorMessage } from '../lib/authErrors'

/**
 * "Forgot password?": Firebase emails a link where the user picks a new
 * password. After that they sign in as usual.
 */
export function ForgotPasswordPage() {
  const { resetPassword } = useAuth()

  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await resetPassword(email.trim())
      setSent(true)
    } catch (err) {
      const code = (err as { code?: string } | null)?.code
      if (code === 'auth/user-not-found') {
        // Show the same message as success, so this page can't be used to
        // find out who has an account.
        setSent(true)
      } else {
        setError(getAuthErrorMessage(err))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1 className="brand">IronVault</h1>
        <h2>Reset your password</h2>

        {sent ? (
          <p role="status" className="success">
            If an account exists for {email.trim()}, we've sent a link to reset your password. Check
            your inbox (and your spam folder).
          </p>
        ) : (
          <form onSubmit={handleSubmit}>
            <p className="muted">Enter your email and we'll send you a link to pick a new password.</p>
            <label>
              Email
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}

            <button type="submit" disabled={submitting}>
              {submitting ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        )}

        <p className="switch">
          <Link to="/login">Back to sign in</Link>
        </p>
      </div>
    </main>
  )
}
