import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

const pendingKey = 'vivu.google.pending';
export const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export function googleRedirectUri() {
  if (!inExpoGo) return 'vivuai://auth/callback';
  const host = Constants.expoConfig?.hostUri;
  if (!host || !/^[\w.-]+(?::\d+)?$/.test(host)) throw new Error('Missing Expo host');
  return `exp://${host}/--/auth/callback`;
}

// Expo Go can restart JS when the browser reopens the project. Never persist the OTP.
export async function rememberGoogleRequest(verifier: string) {
  await SecureStore.setItemAsync(pendingKey, JSON.stringify({
    verifier, uri: googleRedirectUri(), expires: Date.now() + 5 * 60_000,
  }));
}

export function forgetGoogleRequest() {
  return SecureStore.deleteItemAsync(pendingKey);
}

export function readGoogleCode(url: string, uri: string) {
  if (url.split(/[?#]/)[0] !== uri) return null;
  const params = new URL(url).searchParams;
  const code = params.get('code');
  return !params.has('error') && code && /^[\w-]{20,128}$/.test(code) ? code : null;
}

export async function resumeGoogleRequest(url: string | null | undefined) {
  if (!inExpoGo || !url) return null;
  const raw = await SecureStore.getItemAsync(pendingKey);
  if (!raw) return null;
  const pending = JSON.parse(raw);
  if (pending.expires < Date.now()) {
    await forgetGoogleRequest();
    return null;
  }
  const uri = googleRedirectUri();
  if (pending.uri !== uri || url.split(/[?#]/)[0] !== uri) return null;
  await forgetGoogleRequest();
  const authCode = readGoogleCode(url, uri);
  return authCode ? { authCode, codeVerifier: pending.verifier } : null;
}
