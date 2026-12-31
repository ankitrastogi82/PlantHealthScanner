import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { forgetName, readName, rememberName } from './name';
import { clearToken, readToken, saveToken } from './token';

export interface ScanSummary {
  id: string;
  plant_name: string;
  health_status: string;
  thumbnail: string;
  is_sample: boolean;
  timestamp: string;
}

export interface MedicineFix {
  name: string;
  how_to_use: string;
  amazon_url: string;
}

export interface Scan extends ScanSummary {
  issues: string[];
  remedies: string[];
  home_remedies: string[];
  medicine_fixes: MedicineFix[];
  detailed_analysis: string;
  image_base64: string;
}

/** Its message is written for the person using the app. */
export class ApiError extends Error {}

// While developing, the server runs on the same computer as Expo, so its address
// can be worked out. A built app needs EXPO_PUBLIC_BACKEND_URL.
function findServer(): string | null {
  const configured = process.env.EXPO_PUBLIC_BACKEND_URL;
  if (configured) return configured.replace(/\/+$/, '');
  if (!__DEV__) return null;
  if (Platform.OS === 'web') return `http://${window.location.hostname}:8000`;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:8000` : null;
}

// Free hosting puts the server to sleep, and waking it takes about a minute.
const WAKE_UP_MS = 90_000;

let registering: Promise<string> | null = null;

async function send(path: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const server = findServer();
  if (!server) throw new ApiError('This app has no server address set.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${server}/api${path}`, { ...init, signal: controller.signal });
  } catch {
    throw new ApiError(
      controller.signal.aborted
        ? 'This is taking too long. Please try again.'
        : "Can't reach the server. Check your connection and try again.",
    );
  } finally {
    clearTimeout(timer);
  }
}

async function getToken(): Promise<string> {
  const saved = await readToken();
  if (saved) return saved;
  // Requests made at the same moment share one registration.
  registering ??= (async () => {
    // A name is already known here if the server's data was reset.
    const name = await readName();
    const init: RequestInit = name
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name }),
        }
      : { method: 'POST' };
    const response = await send('/devices', init, WAKE_UP_MS);
    if (!response.ok) throw new ApiError('The server is not ready. Please try again.');
    const { token } = await response.json();
    await saveToken(token);
    return token as string;
  })().finally(() => {
    registering = null;
  });
  return registering;
}

async function request<T>(
  path: string,
  { method = 'GET', body, timeoutMs = WAKE_UP_MS }: { method?: string; body?: unknown; timeoutMs?: number } = {},
  retried = false,
): Promise<T> {
  const token = await getToken();
  const response = await send(
    path,
    {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    timeoutMs,
  );
  if (response.status === 401 && !retried) {
    // The server no longer knows this phone, for example after its data was reset.
    await clearToken(token);
    return request(path, { method, body, timeoutMs }, true);
  }
  if (!response.ok) {
    const detail = (await response.json().catch(() => null))?.detail;
    throw new ApiError(
      typeof detail === 'string' ? detail : 'Something went wrong. Please try again.',
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export const analyzePlant = (imageBase64: string) =>
  request<Scan>('/analyze-plant', {
    method: 'POST',
    body: { image_base64: imageBase64 },
    timeoutMs: 200_000,
  });
export const listScans = () => request<ScanSummary[]>('/scans');
export const getScan = (id: string) => request<Scan>(`/scans/${encodeURIComponent(id)}`);
export const deleteScan = (id: string) =>
  request<void>(`/scans/${encodeURIComponent(id)}`, { method: 'DELETE' });

/** Also makes the server forget the name, so the app asks for it again. */
export async function deleteAllScans() {
  await request<void>('/scans', { method: 'DELETE' });
  await forgetName();
}

/** The server adds the IP address itself, because an app cannot see its own public one. */
export async function saveName(name: string) {
  await request<void>('/profile', { method: 'PUT', body: { name } });
  await rememberName(name);
}

export const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
