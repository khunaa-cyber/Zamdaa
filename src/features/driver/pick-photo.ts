import * as ImagePicker from 'expo-image-picker';

import type { DocumentPhoto } from '@/features/database/driver-verification-repository';

const MAX_BYTES = 8 * 1024 * 1024;

/** uri is a local preview of the picked file, shown before it is uploaded. */
export type PhotoResult = { ok: true; photo: DocumentPhoto; uri: string } | { ok: false; message: string | null };

/** Takes or picks one photo and reads its bytes. message is null when the user simply closed the picker. */
export async function pickPhoto(source: 'camera' | 'library', facing: 'front' | 'back' = 'back'): Promise<PhotoResult> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return { ok: false, message: 'Камер ашиглах зөвшөөрөл өгнө үү.' };
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 0.6,
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  };
  const result = source === 'camera'
    ? await ImagePicker.launchCameraAsync({ ...options, cameraType: facing === 'front' ? ImagePicker.CameraType.front : ImagePicker.CameraType.back })
    : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return { ok: false, message: null };
  const mimeType = asset.mimeType === 'image/jpg' ? 'image/jpeg' : asset.mimeType ?? 'image/jpeg';
  if (mimeType !== 'image/jpeg' && mimeType !== 'image/png' && mimeType !== 'image/webp') {
    return { ok: false, message: 'JPG, PNG эсвэл WEBP зураг оруулна уу.' };
  }
  const bytes = await (await fetch(asset.uri)).arrayBuffer();
  if (bytes.byteLength > MAX_BYTES) return { ok: false, message: 'Зураг 8 МБ-аас том байна.' };
  return { ok: true, photo: { bytes, mimeType }, uri: asset.uri };
}
