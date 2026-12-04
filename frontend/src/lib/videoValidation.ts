/** The biggest workout video we accept (100 MB). storage.rules enforces the same limit. */
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024

/**
 * Checks a file before uploading it as a workout video.
 * Returns an error message, or null if the file is OK.
 */
export function checkVideoFile(file: File): string | null {
  if (!file.type.startsWith('video/')) {
    return 'Please choose a video file (MP4, MOV, …).'
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return 'That video is too big. Please choose one under 100 MB.'
  }
  return null
}
