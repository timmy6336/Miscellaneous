// Recipe photos: picked from the gallery or camera, copied into the app's own folder.

import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';
import { newId } from './types';

/** Returns a local file URI for the new photo, or null if cancelled. */
export async function pickPhoto(source: 'library' | 'camera'): Promise<string | null> {
  try {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Camera not allowed', 'Allow camera access in your phone settings to take a photo.');
        return null;
      }
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.7 };
    const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets?.[0]) return null;
    const uri = res.assets[0].uri;
    const dir = FileSystem.documentDirectory;
    if (!dir) return uri; // web preview
    await FileSystem.makeDirectoryAsync(dir + 'photos', { intermediates: true }).catch(() => {});
    const ext = (/\.(\w+)$/.exec(uri)?.[1] ?? 'jpg').toLowerCase();
    const dest = `${dir}photos/${newId()}.${ext}`;
    await FileSystem.copyAsync({ from: uri, to: dest });
    return dest;
  } catch (e) {
    Alert.alert('Couldn’t add the photo', String((e as Error)?.message ?? e));
    return null;
  }
}

export function deletePhoto(uri: string | null | undefined) {
  if (uri && FileSystem.documentDirectory && uri.startsWith(FileSystem.documentDirectory)) FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
}

/** Asks gallery or camera. */
export function choosePhoto(onPicked: (uri: string) => void, onRemove?: () => void) {
  const go = (s: 'library' | 'camera') => pickPhoto(s).then((u) => u && onPicked(u));
  Alert.alert('Recipe photo', undefined, [
    { text: 'Take a photo', onPress: () => go('camera') },
    { text: 'Choose from gallery', onPress: () => go('library') },
    ...(onRemove ? [{ text: 'Remove photo', style: 'destructive' as const, onPress: onRemove }] : []),
    { text: 'Cancel', style: 'cancel' as const },
  ]);
}
