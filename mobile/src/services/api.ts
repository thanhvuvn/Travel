import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const host = Platform.OS === 'web' ? (typeof location === 'undefined' ? 'localhost' : location.hostname)
  : Constants.expoConfig?.hostUri?.split(':')[0] || (Platform.OS === 'android' ? '10.0.2.2' : 'localhost');
const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
export const API_BASE_URL = (configured && !(__DEV__ && /^http:\/\/localhost:4000/.test(configured)) ? configured : 'http://' + host + ':4000/api').replace(/\/$/, '');
const TOKEN_KEY = 'vivu.auth.token';
let token: string | null = null;
let invalidSession: (() => void) | undefined;
export const onInvalidSession = (handler?: () => void) => { invalidSession = handler; };
const web = Platform.OS === 'web';
const WEB_HINT = 'vivu.web.signedIn';
let sessionVersion = 0;
export const currentSession = () => token;
export function checkTransport() {
  if (!__DEV__ && !API_BASE_URL.startsWith('https://')) throw new ApiError('Cần cấu hình máy chủ HTTPS.', 0);
}
export async function restoreToken() {
  await AsyncStorage.multiRemove([TOKEN_KEY,'vivu.pkce.verifier']);
  token = web ? (await AsyncStorage.getItem(WEB_HINT) ? 'cookie' : null) : await SecureStore.getItemAsync(TOKEN_KEY);
  return token;
}
export async function saveToken(value: string | null) {
  sessionVersion++;
  token = null;
  if (web) {
    if (value) await AsyncStorage.setItem(WEB_HINT,'1');
    else await AsyncStorage.removeItem(WEB_HINT);
  } else if (value) {
    await SecureStore.setItemAsync(TOKEN_KEY,value,{keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY});
  } else await SecureStore.deleteItemAsync(TOKEN_KEY);
  token = value;
}
export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
export async function apiRequest<T>(path: string, options: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const { timeoutMs = 15000, ...requestOptions } = options;
  checkTransport();
  const version = sessionVersion;
  const signingIn = ['/auth/google','/auth/register','/auth/login'].includes(path);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (options.signal?.aborted) cancel();
  options.signal?.addEventListener('abort', cancel);
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const requestToken = token;
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...requestOptions, credentials: web && (requestToken || signingIn) ? 'include' : 'omit', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...requestOptions.headers,
        ...(web ? { 'X-Vivu-Client': 'web' } : requestToken ? { Authorization: `Bearer ${requestToken}` } : {}) },
    });
    const body = await response.json();
    if (!response.ok || body.success !== true) {
      if (!signingIn && version === sessionVersion && requestToken === token && requestToken && (response.status === 401 ||
        (response.status === 403 && body.message === 'Tài khoản đã bị khóa.'))) invalidSession?.();
      throw new ApiError(body.message || 'Yêu cầu không thành công.', response.status);
    }
    // Local uploads use a relative URL so they also work after a Wi-Fi change.
    const expandImage = (row: { image?: string; place?: { image?: string }; items?: { place?: { image?: string } }[] }) => {
      if (row?.place) expandImage(row.place);
      if (Array.isArray(row?.items)) row.items.forEach(item => { if (item.place) expandImage(item.place); });
      if (typeof row?.image === 'string' && row.image.startsWith('/api/place-images/')) {
        row.image = new URL(API_BASE_URL).origin + row.image;
      }
    };
    if (Array.isArray(body.data)) body.data.forEach(expandImage);
    else if (Array.isArray(body.data?.rows)) body.data.rows.forEach(expandImage);
    else expandImage(body.data);
    return body.data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('Không thể kết nối máy chủ. Kiểm tra mạng và URL backend.', 0);
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', cancel);
  }
}
