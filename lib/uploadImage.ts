import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { storage } from "./firebase";

/**
 * Uploads a local file (from ImagePicker) to Firebase Storage and returns
 * its public download URL. Local device URIs never get stored in Firestore
 * directly — they only work on the uploading device.
 */
export async function uploadImageAsync(
  localUri: string,
  storagePath: string
): Promise<string> {
  const response = await fetch(localUri);
  const blob = await response.blob();

  const storageRef = ref(storage, storagePath);
  await uploadBytes(storageRef, blob);

  return await getDownloadURL(storageRef);
}