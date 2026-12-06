import { useState, type FormEvent, type ReactNode } from 'react'
import { deleteWorkoutVideoFile } from '../lib/videos'
import { deleteVideo, updateVideo, type WorkoutVideo } from '../lib/workouts'

interface VideoCardProps {
  video: WorkoutVideo
  onChanged: (video: WorkoutVideo) => void
  onDeleted: (videoId: string) => void
  /** Hides Edit and Delete (for the coach, who can only watch and comment). */
  readOnly?: boolean
  /** Shown under the note, e.g. the comment thread. */
  children?: ReactNode
}

/** One uploaded video with its title and note, plus Edit and Delete buttons. */
export function VideoCard({ video, onChanged, onDeleted, readOnly = false, children }: VideoCardProps) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(video.title)
  const [note, setNote] = useState(video.note)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const updated = await updateVideo(video.id, { title: title.trim(), note: note.trim() })
      onChanged(updated)
      setEditing(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!window.confirm(`Delete "${video.title}"? This can't be undone.`)) return
    setError('')
    setBusy(true)
    try {
      await deleteVideo(video.id)
      // The record is gone, so also remove the file. If that fails, it's not
      // worth bothering the user about.
      void deleteWorkoutVideoFile(video.storagePath).catch(() => {})
      onDeleted(video.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete')
      setBusy(false)
    }
  }

  function cancelEdit() {
    setTitle(video.title)
    setNote(video.note)
    setEditing(false)
  }

  return (
    <article className="video-card">
      <video src={video.videoUrl} controls preload="metadata" aria-label={video.title} />

      <div className="video-card-body">
        {editing ? (
          <form onSubmit={handleSave}>
            <label>
              Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required />
            </label>
            <label>
              Note
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={3} />
            </label>
            <div className="button-row">
              <button type="button" className="secondary small" onClick={cancelEdit} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="small" disabled={busy}>
                Save
              </button>
            </div>
          </form>
        ) : (
          <>
            <h4>{video.title}</h4>
            {video.note ? <p className="video-note">{video.note}</p> : <p className="muted">No note</p>}
            {!readOnly && (
              <div className="button-row">
                <button type="button" className="secondary small" onClick={() => setEditing(true)} disabled={busy}>
                  Edit
                </button>
                <button type="button" className="danger small" onClick={() => void handleDelete()} disabled={busy}>
                  Delete
                </button>
              </div>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {children}
      </div>
    </article>
  )
}
