/** The biggest workout video we accept (100 MB). storage.rules enforces the same limit. */
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024

/**
 * Checks a file before uploading it as a workout video.
 * Returns an error message, or null if the file is OK.
 */
/** Video types we accept. storage.rules allows the same list. */
export const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v', 'video/3gpp']

export function checkVideoFile(file: File): string | null {
  if (!VIDEO_TYPES.includes(file.type)) {
    return 'Please choose an MP4, MOV or WebM video.'
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return 'That video is too big. Please choose one under 100 MB.'
  }
  return null
}
