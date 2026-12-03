import { useState } from 'react'

/** Turns "Ada Lovelace" into "AL" (at most two letters). */
function getInitials(name: string): string {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
  return initials || '?'
}

interface AvatarProps {
  name: string
  photoUrl?: string
  size?: 'small' | 'large'
}

/** A round profile picture. Shows the person's initials when there's no photo. */
export function Avatar({ name, photoUrl, size = 'small' }: AvatarProps) {
  // If the image fails to load (e.g. it was deleted), fall back to initials.
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const showPhoto = photoUrl && photoUrl !== failedUrl

  if (showPhoto) {
    return (
      <img
        className={`avatar ${size}`}
        src={photoUrl}
        alt={`${name}'s profile picture`}
        onError={() => setFailedUrl(photoUrl)}
      />
    )
  }
  return (
    <span className={`avatar ${size} initials`} role="img" aria-label={`${name}'s profile picture`}>
      {getInitials(name)}
    </span>
  )
}
