import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Encrypted storage on a phone. Browsers have no equivalent.
const web = Platform.OS === 'web';

export const readItem = async (key: string) =>
  web ? localStorage.getItem(key) : SecureStore.getItemAsync(key);

export const saveItem = async (key: string, value: string) =>
  web ? localStorage.setItem(key, value) : SecureStore.setItemAsync(key, value);

export const removeItem = async (key: string) =>
  web ? localStorage.removeItem(key) : SecureStore.deleteItemAsync(key);
