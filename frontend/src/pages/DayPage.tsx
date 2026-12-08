import { useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { CommentThread } from '../components/CommentThread'
import { ProgramSection } from '../components/ProgramSection'
import { UploadVideoForm } from '../components/UploadVideoForm'
import { VideoCard } from '../components/VideoCard'
import { useProfile } from '../contexts/profile'
import { startCrumbs } from '../lib/breadcrumbs'
import type { Exercise } from '../lib/exercises'
import {
  addComment,
  deleteComment,
  getDayDetail,
  saveDaySummary,
  type Comment,
  type DayDetail,
  type WorkoutVideo,
} from '../lib/workouts'

/**
 * One training day: the program, its videos, the "how it felt" note and the
 * comments. The coach plans the exercises; the lifter logs their sets,
 * uploads videos and writes the note. Both can comment.
 */
export function DayPage() {
  const { profile } = useProfile()
  const isCoach = profile.role === 'coach'
  const { blockId = '', week: weekParam = '', day: dayParam = '' } = useParams()
  const week = Number(weekParam)
  const day = Number(dayParam)

  const [detail, setDetail] = useState<DayDetail | null>(null)
  const [error, setError] = useState('')
  const [showUpload, setShowUpload] = useState(false)

  // The "how did the workout feel?" note.
  const [summary, setSummary] = useState('')
  const [savingSummary, setSavingSummary] = useState(false)
  const [summaryMessage, setSummaryMessage] = useState('')
  const [summaryError, setSummaryError] = useState('')

  useEffect(() => {
    getDayDetail(blockId, week, day)
      .then((d) => {
        setDetail(d)
        setSummary(d.summary)
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)))
  }, [blockId, week, day])

  // Helpers to update the exercises, videos and comments on screen.
  function setExercises(exercises: Exercise[]) {
    setDetail((current) => (current ? { ...current, exercises } : current))
  }
  function setVideos(change: (videos: WorkoutVideo[]) => WorkoutVideo[]) {
    setDetail((current) => (current ? { ...current, videos: change(current.videos) } : current))
  }
  function setComments(change: (comments: Comment[]) => Comment[]) {
    setDetail((current) => (current ? { ...current, comments: change(current.comments) } : current))
  }

  function handleUploaded(video: WorkoutVideo) {
    setVideos((videos) => [...videos, video])
    setShowUpload(false)
  }

  function handleVideoDeleted(videoId: string) {
    setVideos((videos) => videos.filter((v) => v.id !== videoId))
    // The backend deleted the video's comments too.
    setComments((comments) => comments.filter((c) => c.videoId !== videoId))
  }

  /** Builds the props for a comment thread. videoId "" is the day note's thread. */
  function threadProps(videoId: string) {
    return {
      comments: detail?.comments.filter((c) => c.videoId === videoId) ?? [],
      onAdd: async (text: string) => {
        const comment = await addComment(blockId, week, day, { videoId, text })
        setComments((comments) => [...comments, comment])
        return comment
      },
      onDelete: async (comment: Comment) => {
        await deleteComment(comment.id)
        setComments((comments) => comments.filter((c) => c.id !== comment.id))
      },
    }
  }

  async function handleSaveSummary(e: FormEvent) {
    e.preventDefault()
    setSummaryMessage('')
    setSummaryError('')
    setSavingSummary(true)
    try {
      await saveDaySummary(blockId, week, day, summary.trim())
      setSummaryMessage('Saved.')
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setSavingSummary(false)
    }
  }

  return (
    <div className="app-page">
      <AppHeader />
      <main className="app-main">
        <Breadcrumbs
          items={[
            ...startCrumbs(profile.role, detail?.trainee),
            { label: detail?.block.title ?? 'Block', to: `/blocks/${blockId}` },
            { label: `Week ${week}`, to: `/blocks/${blockId}/weeks/${week}` },
            { label: `Day ${day}` },
          ]}
        />

        {error && <p className="error">Could not load this day: {error}</p>}
        {!error && !detail && <p className="muted">Loading…</p>}

        {detail && (
          <>
            <div className="page-title-row spread">
              <h2>
                Week {week} · Day {day}
              </h2>
              {!isCoach && !showUpload && (
                <button type="button" className="upload-button" onClick={() => setShowUpload(true)}>
                  ＋ Upload video
                </button>
              )}
            </div>

            <ProgramSection
              exercises={detail.exercises}
              isCoach={isCoach}
              blockId={blockId}
              week={week}
              day={day}
              profileUnits={profile.units}
              onChange={setExercises}
            />

            {showUpload && (
              <UploadVideoForm
                uid={profile.uid}
                blockId={blockId}
                week={week}
                day={day}
                onUploaded={handleUploaded}
                onCancel={() => setShowUpload(false)}
              />
            )}

            <h3>Workout videos</h3>
            {detail.videos.length === 0 ? (
              <p className="muted">{isCoach ? 'No videos uploaded yet.' : 'No videos yet. Upload your first set!'}</p>
            ) : (
              <div className="video-list">
                {detail.videos.map((video) => (
                  <VideoCard
                    key={video.id}
                    video={video}
                    readOnly={isCoach}
                    onChanged={(updated) =>
                      setVideos((videos) => videos.map((v) => (v.id === updated.id ? updated : v)))
                    }
                    onDeleted={handleVideoDeleted}
                  >
                    <CommentThread label={`Reply to ${video.title}`} {...threadProps(video.id)} />
                  </VideoCard>
                ))}
              </div>
            )}

            <section className="summary-box">
              {isCoach ? (
                <>
                  <h3>How did this workout feel?</h3>
                  {detail.summary ? (
                    <p className="video-note">{detail.summary}</p>
                  ) : (
                    <p className="muted">No note yet.</p>
                  )}
                </>
              ) : (
                <form onSubmit={handleSaveSummary}>
                  <label>
                    <h3>How did this workout feel?</h3>
                    <textarea
                      value={summary}
                      onChange={(e) => {
                        setSummary(e.target.value)
                        setSummaryMessage('')
                      }}
                      maxLength={2000}
                      rows={4}
                      placeholder="Energy, sleep, aches, how heavy things felt…"
                    />
                  </label>
                  {summaryError && (
                    <p role="alert" className="error">
                      {summaryError}
                    </p>
                  )}
                  <div className="button-row">
                    {summaryMessage && (
                      <span role="status" className="done">
                        ✓ {summaryMessage}
                      </span>
                    )}
                    <button type="submit" className="secondary" disabled={savingSummary}>
                      {savingSummary ? 'Saving…' : 'Save note'}
                    </button>
                  </div>
                </form>
              )}

              <h4 className="thread-heading">Comments</h4>
              <CommentThread label="Reply to the day note" {...threadProps('')} />
            </section>
          </>
        )}
      </main>
    </div>
  )
}
