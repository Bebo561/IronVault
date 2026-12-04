import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteWorkoutVideoFile, uploadWorkoutVideo } from '../lib/videos'
import { addVideo, deleteVideo, getDayDetail, saveDaySummary, updateVideo } from '../lib/workouts'
import { makeVideo, testBlock } from '../test/trainingFixtures'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { DayPage } from './DayPage'

vi.mock('../lib/workouts', () => ({
  getDayDetail: vi.fn(),
  addVideo: vi.fn(),
  updateVideo: vi.fn(),
  deleteVideo: vi.fn(),
  saveDaySummary: vi.fn(),
}))
vi.mock('../lib/videos', () => ({
  uploadWorkoutVideo: vi.fn(),
  deleteWorkoutVideoFile: vi.fn(),
}))

const squat = makeVideo()
const UPLOADED = { url: 'https://firebasestorage.googleapis.com/v0/b/x/o/new.mp4', path: 'workout-videos/user-123/b1/2-bench.mp4' }

function videoFile(sizeBytes = 1000, type = 'video/mp4'): File {
  return new File([new Uint8Array(sizeBytes)], 'bench.mp4', { type })
}

function renderPage() {
  return renderWithAuth(
    <Routes>
      <Route path="/blocks/:blockId/weeks/:week/days/:day" element={<DayPage />} />
    </Routes>,
    { profile: makeProfile({ role: 'trainee' }), route: '/blocks/b1/weeks/2/days/3' },
  )
}

/** Opens the upload panel and fills it in. */
async function fillUploadForm(user: ReturnType<typeof userEvent.setup>, file: File, title = 'Bench 5x5') {
  await user.click(screen.getByRole('button', { name: /upload video/i }))
  await user.upload(screen.getByLabelText(/video file/i), file)
  await user.type(screen.getByLabelText('Title'), title)
  await user.type(screen.getByLabelText('Note'), 'Bar speed good')
}

describe('DayPage', () => {
  beforeEach(() => {
    vi.mocked(getDayDetail).mockResolvedValue({
      block: testBlock,
      week: 2,
      day: 3,
      videos: [squat],
      summary: 'Felt strong',
    })
    vi.mocked(deleteWorkoutVideoFile).mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('shows the videos with their titles and notes, and the day note', async () => {
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Week 2 · Day 3' })).toBeInTheDocument()
    expect(getDayDetail).toHaveBeenCalledWith('b1', 2, 3)
    expect(screen.getByRole('heading', { name: 'Squat top set' })).toBeInTheDocument()
    expect(screen.getByText('Moved fast')).toBeInTheDocument()
    expect(screen.getByLabelText('Squat top set')).toHaveAttribute('src', squat.videoUrl)
    expect(screen.getByLabelText(/how did this workout feel/i)).toHaveValue('Felt strong')
  })

  it('shows an empty state with no videos', async () => {
    vi.mocked(getDayDetail).mockResolvedValue({ block: testBlock, week: 2, day: 3, videos: [], summary: '' })
    renderPage()
    expect(await screen.findByText(/no videos yet/i)).toBeInTheDocument()
  })

  it('uploads a video, then saves it and shows it in the list', async () => {
    const user = userEvent.setup()
    vi.mocked(uploadWorkoutVideo).mockImplementation(async (_uid, _block, _file, onProgress) => {
      onProgress(0.5)
      return UPLOADED
    })
    const bench = makeVideo({ id: 'v2', title: 'Bench 5x5', note: 'Bar speed good', videoUrl: UPLOADED.url })
    vi.mocked(addVideo).mockResolvedValue(bench)
    renderPage()
    await screen.findByRole('heading', { name: 'Squat top set' })

    const file = videoFile()
    await fillUploadForm(user, file)
    await user.click(screen.getByRole('button', { name: 'Upload' }))

    expect(uploadWorkoutVideo).toHaveBeenCalledWith('user-123', 'b1', file, expect.any(Function))
    expect(addVideo).toHaveBeenCalledWith('b1', 2, 3, {
      title: 'Bench 5x5',
      note: 'Bar speed good',
      videoUrl: UPLOADED.url,
      storagePath: UPLOADED.path,
    })
    expect(await screen.findByRole('heading', { name: 'Bench 5x5' })).toBeInTheDocument()
    // The panel closes and the Upload button comes back.
    expect(screen.getByRole('button', { name: /upload video/i })).toBeInTheDocument()
  })

  it('rejects videos over 100 MB', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('heading', { name: 'Squat top set' })

    await fillUploadForm(user, videoFile(100 * 1024 * 1024 + 1))
    await user.click(screen.getByRole('button', { name: 'Upload' }))

    expect(screen.getByRole('alert')).toHaveTextContent(/too big/i)
    expect(uploadWorkoutVideo).not.toHaveBeenCalled()
  })

  it('rejects files that are not videos', async () => {
    const user = userEvent.setup({ applyAccept: false }) // let us pick a non-video file
    renderPage()
    await screen.findByRole('heading', { name: 'Squat top set' })

    await fillUploadForm(user, new File(['x'], 'notes.pdf', { type: 'application/pdf' }))
    await user.click(screen.getByRole('button', { name: 'Upload' }))

    expect(screen.getByRole('alert')).toHaveTextContent(/video file/i)
    expect(uploadWorkoutVideo).not.toHaveBeenCalled()
  })

  it('deletes the uploaded file if saving the video fails', async () => {
    const user = userEvent.setup()
    vi.mocked(uploadWorkoutVideo).mockResolvedValue(UPLOADED)
    vi.mocked(addVideo).mockRejectedValue(new Error('title is required'))
    renderPage()
    await screen.findByRole('heading', { name: 'Squat top set' })

    await fillUploadForm(user, videoFile())
    await user.click(screen.getByRole('button', { name: 'Upload' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('title is required')
    expect(deleteWorkoutVideoFile).toHaveBeenCalledWith(UPLOADED.path)
  })

  it("edits a video's title and note", async () => {
    const user = userEvent.setup()
    vi.mocked(updateVideo).mockResolvedValue({ ...squat, title: 'Squat 150kg', note: 'PR!' })
    renderPage()
    await screen.findByRole('heading', { name: 'Squat top set' })

    await user.click(screen.getByRole('button', { name: 'Edit' }))
    await user.clear(screen.getByLabelText('Title'))
    await user.type(screen.getByLabelText('Title'), 'Squat 150kg')
    await user.clear(screen.getByLabelText('Note'))
    await user.type(screen.getByLabelText('Note'), 'PR!')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(updateVideo).toHaveBeenCalledWith('v1', { title: 'Squat 150kg', note: 'PR!' })
    expect(await screen.findByRole('heading', { name: 'Squat 150kg' })).toBeInTheDocument()
    expect(screen.getByText('PR!')).toBeInTheDocument()
  })

  it('deletes a video after confirming, including its file', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.mocked(deleteVideo).mockResolvedValue(undefined)
    renderPage()
    await screen.findByRole('heading', { name: 'Squat top set' })

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(deleteVideo).toHaveBeenCalledWith('v1')
    await waitFor(() => expect(deleteWorkoutVideoFile).toHaveBeenCalledWith(squat.storagePath))
    expect(screen.queryByRole('heading', { name: 'Squat top set' })).not.toBeInTheDocument()
  })

  it('keeps the video if the delete is cancelled', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderPage()
    await screen.findByRole('heading', { name: 'Squat top set' })

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(deleteVideo).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Squat top set' })).toBeInTheDocument()
  })

  it('saves the "how did it feel" note', async () => {
    const user = userEvent.setup()
    vi.mocked(saveDaySummary).mockResolvedValue(undefined)
    renderPage()
    const box = await screen.findByLabelText(/how did this workout feel/i)

    await user.clear(box)
    await user.type(box, 'Tired but good')
    await user.click(screen.getByRole('button', { name: 'Save note' }))

    expect(saveDaySummary).toHaveBeenCalledWith('b1', 2, 3, 'Tired but good')
    expect(await screen.findByRole('status')).toHaveTextContent('Saved.')
  })
})
