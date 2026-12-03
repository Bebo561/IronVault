import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Avatar } from './Avatar'

describe('Avatar', () => {
  it('shows the photo when there is one', () => {
    render(<Avatar name="Ada Lovelace" photoUrl="https://example.com/ada.png" />)
    const img = screen.getByRole('img', { name: "Ada Lovelace's profile picture" })
    expect(img).toHaveAttribute('src', 'https://example.com/ada.png')
  })

  it('shows initials when there is no photo', () => {
    render(<Avatar name="Ada Lovelace" />)
    expect(screen.getByRole('img', { name: "Ada Lovelace's profile picture" })).toHaveTextContent('AL')
  })

  it('uses at most two initials', () => {
    render(<Avatar name="mary jane van dyke" />)
    expect(screen.getByRole('img')).toHaveTextContent('MJ')
  })

  it('falls back to initials if the photo fails to load', () => {
    render(<Avatar name="Ada" photoUrl="https://example.com/missing.png" />)
    fireEvent.error(screen.getByRole('img'))
    expect(screen.getByRole('img')).toHaveTextContent('A')
  })
})
