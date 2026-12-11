/** The biggest profile photo we accept (2 MB). storage.rules enforces the same limit. */
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024

/**
 * Checks a file before uploading it as a profile photo.
 * Returns an error message, or null if the file is OK.
 */
/** Image types we accept. storage.rules allows the same list (no SVG: it can contain scripts). */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

export function checkPhotoFile(file: File): string | null {
  if (!PHOTO_TYPES.includes(file.type)) {
    return 'Please choose a JPG, PNG, WebP or GIF image.'
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return 'That image is too big. Please choose one under 2 MB.'
  }
  return null
}
