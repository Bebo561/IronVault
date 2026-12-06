import { useState, type FormEvent } from 'react'
import { useProfile } from '../contexts/profile'
import { formatDateTime } from '../lib/dates'
import type { Comment } from '../lib/workouts'

interface CommentThreadProps {
  /** The comments in this thread, oldest first. */
  comments: Comment[]
  /** Saves a new comment and returns it. */
  onAdd: (text: string) => Promise<Comment>
  /** Deletes one of your own comments. */
  onDelete: (comment: Comment) => Promise<void>
  /** Used in the reply box's label, e.g. "Reply to Squat top set". */
  label: string
}

/**
 * A back-and-forth between the lifter and their coach, under a video or under
 * the day's note. The coach's comments get a red "Coach" label.
 */
export function CommentThread({ comments, onAdd, onDelete, label }: CommentThreadProps) {
  const { profile } = useProfile()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    setError('')
    setBusy(true)
    try {
      await onAdd(text.trim())
      setText('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post your comment')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(comment: Comment) {
    if (!window.confirm('Delete this comment?')) return
    setError('')
    try {
      await onDelete(comment)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete the comment')
    }
  }

  return (
    <div className="comment-thread">
      {comments.length > 0 && (
        <ul className="comment-list">
          {comments.map((comment) => (
            <li key={comment.id} className={`comment ${comment.authorRole === 'coach' ? 'from-coach' : ''}`}>
              <div className="comment-meta">
                <strong>{comment.authorName}</strong>
                {comment.authorRole === 'coach' && <span className="coach-badge">Coach</span>}
                <span className="muted">{formatDateTime(comment.createdAt)}</span>
                {comment.authorId === profile.uid && (
                  <button
                    type="button"
                    className="link-button"
                    aria-label={`Delete comment: ${comment.text}`}
                    onClick={() => void handleDelete(comment)}
                  >
                    Delete
                  </button>
                )}
              </div>
              <p className="comment-text">{comment.text}</p>
            </li>
          ))}
        </ul>
      )}

      <form className="comment-form" onSubmit={handleSubmit}>
        <textarea
          aria-label={label}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={1000}
          rows={1}
          placeholder="Write a reply…"
          disabled={busy}
        />
        <button type="submit" className="small" disabled={busy || !text.trim()}>
          {busy ? 'Posting…' : 'Reply'}
        </button>
      </form>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </div>
  )
}
