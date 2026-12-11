import { useEffect, useState, type FormEvent } from 'react'
import { AppHeader } from '../components/AppHeader'
import { LifterTile } from '../components/LifterTile'
import { useProfile } from '../contexts/profile'
import { formatDate } from '../lib/dates'
import { createInvite, inviteUrl, type Invite } from '../lib/invites'
import { addTrainee, listTrainees, type UserProfile } from '../lib/users'

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/**
 * The coach's home page: a tile for each lifter, a form to add a lifter who
 * already has an account, and invite links for people who don't.
 */
export function CoachHomePage() {
  const { profile } = useProfile()

  const [lifters, setLifters] = useState<UserProfile[] | null>(null) // null = still loading
  const [loadError, setLoadError] = useState('')

  const [email, setEmail] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')
  const [addSent, setAddSent] = useState('')

  const [invite, setInvite] = useState<Invite | null>(null)
  const [inviting, setInviting] = useState(false)
  const [inviteError, setInviteError] = useState('')
  const [copied, setCopied] = useState(false)

  // Load the lifters when the page opens.
  useEffect(() => {
    listTrainees()
      .then(setLifters)
      .catch((err: unknown) => setLoadError(errorMessage(err)))
  }, [])

  async function handleAdd(e: FormEvent) {
    e.preventDefault()
    setAddError('')
    setAddSent('')
    setAdding(true)
    try {
      // The lifter has to accept first, so they don't appear in the list yet.
      const { message } = await addTrainee(email.trim())
      setAddSent(message)
      setEmail('')
    } catch (err) {
      setAddError(errorMessage(err))
    } finally {
      setAdding(false)
    }
  }

  async function handleInvite() {
    setInviteError('')
    setCopied(false)
    setInviting(true)
    try {
      setInvite(await createInvite())
    } catch (err) {
      setInviteError(errorMessage(err))
    } finally {
      setInviting(false)
    }
  }

  async function handleCopy(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      // Some browsers block the clipboard; the link is selectable in the box.
      setInviteError('Could not copy. Select the link and copy it yourself.')
    }
  }

  const link = invite ? inviteUrl(invite.code) : ''

  return (
    <div className="app-page">
      <AppHeader />

      <main className="app-main">
        <h2>Welcome back, {profile.displayName}</h2>

        <section>
          <h3>Your lifters</h3>
          {loadError && <p className="error">Could not load your lifters: {loadError}</p>}
          {!loadError && lifters === null && <p className="muted">Loading lifters…</p>}
          {lifters?.length === 0 && (
            <p className="muted">You don't have any lifters yet. Add one by email or send an invite link below.</p>
          )}
          {lifters && lifters.length > 0 && (
            <div className="lifter-grid">
              {lifters.map((lifter) => (
                <LifterTile key={lifter.uid} lifter={lifter} />
              ))}
            </div>
          )}
        </section>

        <section>
          <h3>Add a lifter</h3>
          <form className="add-form" onSubmit={handleAdd}>
            <input
              type="email"
              aria-label="Lifter email"
              placeholder="lifter@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <button type="submit" disabled={adding}>
              {adding ? 'Sending…' : 'Send request'}
            </button>
          </form>
          <p className="muted small-text">
            They must already have a lifter account. They'll join your list once they accept.
          </p>
          {addSent && (
            <p role="status" className="success">
              {addSent}
            </p>
          )}
          {addError && (
            <p role="alert" className="error">
              {addError}
            </p>
          )}
        </section>

        <section>
          <h3>Invite a lifter</h3>
          <p className="muted small-text">
            Not signed up yet? Send them a link. They'll make an account and join you in one step.
          </p>
          {invite ? (
            <div className="invite-box">
              <div className="add-form">
                <input
                  type="text"
                  aria-label="Invite link"
                  value={link}
                  readOnly
                  onFocus={(e) => e.target.select()}
                />
                <button type="button" onClick={() => void handleCopy(link)}>
                  {copied ? 'Copied!' : 'Copy link'}
                </button>
              </div>
              <p className="muted small-text">
                Expires {formatDate(invite.expiresAt)}. Works once.{' '}
                <button type="button" className="link-button" disabled={inviting} onClick={() => void handleInvite()}>
                  Make another
                </button>
              </p>
            </div>
          ) : (
            <button type="button" className="secondary invite-button" disabled={inviting} onClick={() => void handleInvite()}>
              {inviting ? 'Making link…' : 'Create invite link'}
            </button>
          )}
          {inviteError && (
            <p role="alert" className="error">
              {inviteError}
            </p>
          )}
        </section>
      </main>
    </div>
  )
}
