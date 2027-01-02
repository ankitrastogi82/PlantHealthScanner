import { readItem, removeItem, saveItem } from './storage';

// Remembered on this device, so the person is asked only once.
const KEY = 'plant-health-user-name';

export const readName = () => readItem(KEY);
export const rememberName = (name: string) => saveItem(KEY, name);
export const forgetName = () => removeItem(KEY);
