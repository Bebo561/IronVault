import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { makeComment } from '../test/trainingFixtures'
import { makeProfile, renderWithAuth } from '../test/renderWithAuth'
import { CommentThread } from './CommentThread'

const ada = makeProfile({ role: 'trainee' })

function renderThread(onAdd = vi.fn(), onDelete = vi.fn()) {
  return renderWithAuth(
    <CommentThread
      label="Reply to Squat"
      comments={[makeComment(), makeComment({ id: 'c2', authorId: 'user-123', authorName: 'Ada', authorRole: 'trainee', text: 'Mine' })]}
      onAdd={onAdd}
      onDelete={onDelete}
    />,
    { profile: ada },
  )
}

describe('CommentThread', () => {
  it('labels the coach and only lets you delete your own comments', () => {
    renderThread()
    const [fromCoach, fromMe] = screen.getAllByRole('listitem')
    expect(fromCoach).toHaveTextContent('Coach Carter')
    expect(fromCoach).toHaveTextContent('Coach')
    expect(fromCoach).toHaveClass('from-coach')
    expect(fromMe).not.toHaveClass('from-coach')
    expect(screen.getAllByRole('button', { name: /delete comment/i })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Delete comment: Mine' })).toBeInTheDocument()
  })

  it("can't send an empty reply", async () => {
    const user = userEvent.setup()
    renderThread()
    expect(screen.getByRole('button', { name: 'Reply' })).toBeDisabled()
    await user.type(screen.getByLabelText('Reply to Squat'), '   ')
    expect(screen.getByRole('button', { name: 'Reply' })).toBeDisabled()
  })

  it('keeps the text and shows the error if posting fails', async () => {
    const user = userEvent.setup()
    const onAdd = vi.fn().mockRejectedValue(new Error('comment must be 1000 characters or fewer'))
    renderThread(onAdd)

    await user.type(screen.getByLabelText('Reply to Squat'), 'Hello')
    await user.click(screen.getByRole('button', { name: 'Reply' }))

    expect(onAdd).toHaveBeenCalledWith('Hello')
    expect(await screen.findByRole('alert')).toHaveTextContent('1000 characters')
    expect(screen.getByLabelText('Reply to Squat')).toHaveValue('Hello')
  })
})
