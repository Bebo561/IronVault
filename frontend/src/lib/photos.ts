import { getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { storage } from './firebase'

/**
 * Uploads a profile photo to Firebase Storage at profile-photos/{uid}
 * (replacing any old one) and returns the URL to display it.
 *
 * Check the file with checkPhotoFile() first.
 */
export async function uploadProfilePhoto(uid: string, file: File): Promise<string> {
  const photoRef = ref(storage, `profile-photos/${uid}`)
  await uploadBytes(photoRef, file, { contentType: file.type })
  const url = await getDownloadURL(photoRef)

  // The URL stays the same when a photo is replaced, so browsers would keep
  // showing the old (cached) one. Adding a "version" number fixes that.
  return `${url}&v=${Date.now()}`
}
