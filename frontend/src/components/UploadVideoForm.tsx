import { useState, type FormEvent } from 'react'
import { checkVideoFile, VIDEO_TYPES } from '../lib/videoValidation'
import { deleteWorkoutVideoFile, uploadWorkoutVideo } from '../lib/videos'
import { addVideo, type WorkoutVideo } from '../lib/workouts'

interface UploadVideoFormProps {
  uid: string
  blockId: string
  week: number
  day: number
  onUploaded: (video: WorkoutVideo) => void
  onCancel: () => void
}

/** The panel for uploading a new workout video with a title and a note. */
export function UploadVideoForm({ uid, blockId, week, day, onUploaded, onCancel }: UploadVideoFormProps) {
  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [progress, setProgress] = useState<number | null>(null) // null = not uploading
  const [error, setError] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!file) {
      setError('Please choose a video.')
      return
    }
    const problem = checkVideoFile(file)
    if (problem) {
      setError(problem)
      return
    }

    // Step 1: upload the file to Firebase Storage, showing progress.
    setProgress(0)
    let uploaded: { url: string; path: string }
    try {
      uploaded = await uploadWorkoutVideo(uid, blockId, file, setProgress)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
      setProgress(null)
      return
    }

    // Step 2: save the title, note and file location in our backend.
    try {
      const video = await addVideo(blockId, week, day, {
        title: title.trim(),
        note: note.trim(),
        videoUrl: uploaded.url,
        storagePath: uploaded.path,
      })
      onUploaded(video)
    } catch (err) {
      // Saving failed, so remove the uploaded file instead of leaving it unused.
      void deleteWorkoutVideoFile(uploaded.path).catch(() => {})
      setError(err instanceof Error ? err.message : 'Could not save the video')
      setProgress(null)
    }
  }

  const uploading = progress !== null

  return (
    <form className="upload-panel" onSubmit={handleSubmit}>
      <h3>Upload a workout video</h3>
      <label>
        Video file (up to 100 MB)
        <input
          type="file"
          accept={VIDEO_TYPES.join(",")}
          disabled={uploading}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </label>
      <label>
        Title
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={100}
          placeholder="e.g. Squat top set 140kg x 3"
          disabled={uploading}
          required
        />
      </label>
      <label>
        Note
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={1000}
          rows={3}
          placeholder="Comments on this video (optional)"
          disabled={uploading}
        />
      </label>

      {uploading && (
        <div className="progress" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress-fill" style={{ width: `${progress * 100}%` }} />
          <span>Uploading… {Math.round(progress * 100)}%</span>
        </div>
      )}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <div className="button-row">
        <button type="button" className="secondary" onClick={onCancel} disabled={uploading}>
          Cancel
        </button>
        <button type="submit" disabled={uploading}>
          {uploading ? 'Uploading…' : 'Upload'}
        </button>
      </div>
    </form>
  )
}
