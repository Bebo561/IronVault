import { useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { AppHeader } from '../components/AppHeader'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { UploadVideoForm } from '../components/UploadVideoForm'
import { VideoCard } from '../components/VideoCard'
import { useProfile } from '../contexts/profile'
import { getDayDetail, saveDaySummary, type DayDetail, type WorkoutVideo } from '../lib/workouts'

/** One training day: its videos, an upload button, and a "how it felt" note. */
export function DayPage() {
  const { profile } = useProfile()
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

  // Helpers to update the list of videos on screen.
  function setVideos(change: (videos: WorkoutVideo[]) => WorkoutVideo[]) {
    setDetail((current) => (current ? { ...current, videos: change(current.videos) } : current))
  }

  function handleUploaded(video: WorkoutVideo) {
    setVideos((videos) => [...videos, video])
    setShowUpload(false)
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
            { label: 'Home', to: '/' },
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
              {!showUpload && (
                <button type="button" className="upload-button" onClick={() => setShowUpload(true)}>
                  ＋ Upload video
                </button>
              )}
            </div>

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
              <p className="muted">No videos yet. Upload your first set!</p>
            ) : (
              <div className="video-list">
                {detail.videos.map((video) => (
                  <VideoCard
                    key={video.id}
                    video={video}
                    onChanged={(updated) =>
                      setVideos((videos) => videos.map((v) => (v.id === updated.id ? updated : v)))
                    }
                    onDeleted={(id) => setVideos((videos) => videos.filter((v) => v.id !== id))}
                  />
                ))}
              </div>
            )}

            <form className="summary-box" onSubmit={handleSaveSummary}>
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
          </>
        )}
      </main>
    </div>
  )
}
