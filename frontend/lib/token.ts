import { readItem, removeItem, saveItem } from './storage';

// This token is what ties past scans to this phone.
const KEY = 'plant-health-device-token';

export const readToken = () => readItem(KEY);
export const saveToken = (token: string) => saveItem(KEY, token);

/** Clears the token only if it is still the rejected one, not a newer replacement. */
export async function clearToken(rejected: string) {
  if ((await readToken()) === rejected) await removeItem(KEY);
}
