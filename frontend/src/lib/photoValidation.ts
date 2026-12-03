/** The biggest profile photo we accept (2 MB). storage.rules enforces the same limit. */
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024

/**
 * Checks a file before uploading it as a profile photo.
 * Returns an error message, or null if the file is OK.
 */
export function checkPhotoFile(file: File): string | null {
  if (!file.type.startsWith('image/')) {
    return 'Please choose an image file (JPG, PNG, …).'
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return 'That image is too big. Please choose one under 2 MB.'
  }
  return null
}
