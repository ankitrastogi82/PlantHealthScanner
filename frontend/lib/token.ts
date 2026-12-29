import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// This token is what ties past scans to this phone, so it lives in the
// phone's encrypted storage. Browsers have no equivalent.
const KEY = 'plant-health-device-token';
const web = Platform.OS === 'web';

export const readToken = async () =>
  web ? localStorage.getItem(KEY) : SecureStore.getItemAsync(KEY);

export const saveToken = async (token: string) =>
  web ? localStorage.setItem(KEY, token) : SecureStore.setItemAsync(KEY, token);

/** Clears the token only if it is still the rejected one, not a newer replacement. */
export async function clearToken(rejected: string) {
  if ((await readToken()) !== rejected) return;
  if (web) localStorage.removeItem(KEY);
  else await SecureStore.deleteItemAsync(KEY);
}
