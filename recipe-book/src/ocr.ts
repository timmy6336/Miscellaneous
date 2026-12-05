// Reading text from a photo with Google's on-device text recognition
// (no upload, works offline). Phone app only.

import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';

export const ocrAvailable = Platform.OS === 'android' || Platform.OS === 'ios';

/** Takes (or picks) a photo and returns the text in it, or null if cancelled. */
export async function photoText(source: 'camera' | 'library'): Promise<string | null> {
  if (!ocrAvailable) throw new Error('Reading labels needs the phone app.');
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Camera not allowed', 'Allow camera access in your phone settings to photograph a label.');
      return null;
    }
  }
  // Cropping to the label helps the reader skip the rest of the package.
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, quality: 1 };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.[0]) return null;
  const TextRecognition = require('@react-native-ml-kit/text-recognition').default as typeof import('@react-native-ml-kit/text-recognition').default;
  const r = await TextRecognition.recognize(res.assets[0].uri);
  return r.text;
}
