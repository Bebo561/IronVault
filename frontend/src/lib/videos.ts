import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage'
import { storage } from './firebase'

/**
 * Uploads a workout video to Firebase Storage.
 *
 * The file goes to workout-videos/{uid}/{blockId}/{time}-{file name}.
 * onProgress is called with a number from 0 to 1 as the upload goes.
 * Returns the URL to watch the video and the path (needed to delete it later).
 *
 * Check the file with checkVideoFile() first.
 */
export async function uploadWorkoutVideo(
  uid: string,
  blockId: string,
  file: File,
  onProgress: (fraction: number) => void,
): Promise<{ url: string; path: string }> {
  // Replace anything unusual in the file name so the path stays simple.
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const path = `workout-videos/${uid}/${blockId}/${Date.now()}-${safeName}`
  const videoRef = ref(storage, path)

  // uploadBytesResumable (unlike uploadBytes) lets us watch the progress.
  const task = uploadBytesResumable(videoRef, file, { contentType: file.type })
  task.on('state_changed', (snapshot) => {
    onProgress(snapshot.bytesTransferred / snapshot.totalBytes)
  })
  await task // wait until the upload finishes (or fails)

  const url = await getDownloadURL(videoRef)
  return { url, path }
}

/** Deletes a workout video file from Firebase Storage. */
export function deleteWorkoutVideoFile(path: string): Promise<void> {
  return deleteObject(ref(storage, path))
}
