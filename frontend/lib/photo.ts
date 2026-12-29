import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

// Kept here and not in the screen's address, because file paths on a phone can
// contain % signs that get changed when they pass through an address.
let chosen: string | null = null;
export const chosenPhoto = () => chosen;

/** Returns false if the person backed out without choosing a photo. */
export async function choosePhoto(source: 'camera' | 'library'): Promise<boolean> {
  if (source === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) {
      throw new Error('Camera access is off. Turn it on for this app in your phone settings.');
    }
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9 };
  const picked =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (picked.canceled) return false;
  chosen = picked.assets[0].uri;
  return true;
}

/** Shrinks the photo so it uploads quickly on mobile data. */
export async function preparePhoto(uri: string): Promise<string> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const longest = Math.max(original.width, original.height);
  const image =
    longest <= 1280
      ? original
      : await ImageManipulator.manipulate(uri)
          .resize(original.width >= original.height ? { width: 1280 } : { height: 1280 })
          .renderAsync();
  const saved = await image.saveAsync({ base64: true, compress: 0.8, format: SaveFormat.JPEG });
  if (!saved.base64) throw new Error('The photo could not be read.');
  return saved.base64;
}
