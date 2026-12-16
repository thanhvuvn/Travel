import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiRequest, onInvalidSession, restoreToken, saveToken } from '../services/api';

export const PKCE_VERIFIER_KEY = 'vivu.pkce.verifier';
export type UserRole = 'guest' | 'user' | 'admin';
export interface UserProfile { id: string; name: string; email: string; role: 'user' | 'admin'; }
type AuthResult = { ok: boolean; error?: string };
interface AuthContextValue {
  user: UserProfile | null;
  role: UserRole;
  isLoading: boolean;
  isGoogleSigningIn: boolean;
  isAuthModalVisible: boolean;
  authModalInitialTab: 'login' | 'register';
  openAuthModal: (tab?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  login: (email: string, password: string) => Promise<AuthResult>;
  loginWithGoogle: (tokens: {
    idToken?: string;
    accessToken?: string;
    authCode?: string;
    codeVerifier?: string;
  }) => Promise<AuthResult>;
  loginWithSessionToken: (token: string) => Promise<AuthResult>;
  register: (name: string, email: string, password: string) => Promise<AuthResult>;
  logout: () => void;
}
const AuthContext = createContext<AuthContextValue>(null!);
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [isAuthModalVisible, setIsAuthModalVisible] = useState(false);
  const [authModalInitialTab, setAuthModalInitialTab] = useState<'login' | 'register'>('login');
  const generation = useRef(0);
  const logout = () => {
    generation.current++;
    setUser(null);
    void saveToken(null).catch(() => {});
  };
  useEffect(() => {
    let mounted = true;
    const version = generation.current;
    onInvalidSession(logout);
    (async () => {
      try {
        if (await restoreToken()) {
          const profile = await apiRequest<UserProfile>('/auth/me');
          if (mounted && version === generation.current) setUser(profile);
        }
      } catch { /* Không giả lập session khi offline; có thể đăng nhập lại. */ }
      finally { if (mounted) setIsLoading(false); }
    })();
    return () => { mounted = false; onInvalidSession(undefined); };
  }, []);
  const authenticate = async (path: string, body: object): Promise<AuthResult> => {
    const version = ++generation.current;
    try {
      const result = await apiRequest<{ token: string; user: UserProfile }>(path, { method: 'POST', body: JSON.stringify(body) });
      if (version !== generation.current) return { ok: false, error: 'Yêu cầu đã hủy.' };
      await saveToken(result.token);
      setUser(result.user);
      setIsAuthModalVisible(false);
      return { ok: true };
    } catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Không thể đăng nhập.' }; }
  };
  const handledGoogleTokens = useRef(new Set<string>());
  const loginWithGoogle = async (tokens: {
    idToken?: string;
    accessToken?: string;
    authCode?: string;
    codeVerifier?: string;
  }): Promise<AuthResult> => {
    const key = tokens.authCode || tokens.accessToken || tokens.idToken || '';
    if (key && handledGoogleTokens.current.has(key)) return { ok: true };
    if (key) handledGoogleTokens.current.add(key);
    setIsGoogleSigningIn(true);
    try {
      const res = await authenticate('/auth/google', tokens);
      if (!res.ok && key) handledGoogleTokens.current.delete(key);
      return res;
    } finally {
      setIsGoogleSigningIn(false);
    }
  };

  // Backend đã xác thực Google + lưu user vào Supabase, trả về JWT của hệ thống
  const loginWithSessionToken = async (token: string): Promise<AuthResult> => {
    if (!token || handledGoogleTokens.current.has(token)) return { ok: true };
    handledGoogleTokens.current.add(token);
    const version = ++generation.current;
    try {
      await saveToken(token);
      const profile = await apiRequest<UserProfile>('/auth/me');
      if (version !== generation.current) return { ok: false, error: 'Yêu cầu đã hủy.' };
      setUser(profile);
      setIsAuthModalVisible(false);
      return { ok: true };
    } catch (error) {
      await saveToken(null).catch(() => {});
      return { ok: false, error: error instanceof Error ? error.message : 'Không thể đăng nhập.' };
    }
  };

  // Bắt deep link exp://.../--/auth/callback#provider_token=... kể cả khi Expo Go khởi động lại app
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const handleUrl = (url?: string | null) => {
      if (!url) return;
      const codeMatch = /[?&]code=([0-9a-fA-F-]{20,64})/.exec(url);
      if (codeMatch) {
        setIsAuthModalVisible(false);
        setIsGoogleSigningIn(true);
        const authCode = decodeURIComponent(codeMatch[1]);
        void AsyncStorage.getItem(PKCE_VERIFIER_KEY)
          .then((verifier) => {
            if (verifier) {
              return loginWithGoogle({ authCode, codeVerifier: verifier });
            }
            setIsGoogleSigningIn(false);
            return undefined;
          })
          .catch(() => setIsGoogleSigningIn(false));
        return;
      }
      const session = /[#?&]vivu_token=([^&]+)/.exec(url);
      if (session) {
        void loginWithSessionToken(decodeURIComponent(session[1]));
        return;
      }
      if (!url.includes('provider_token=')) return;
      const match = /[#?&]provider_token=([^&]+)/.exec(url);
      if (!match) return;
      void loginWithGoogle({ accessToken: decodeURIComponent(match[1]) });
    };
    void Linking.getInitialURL().then(handleUrl).catch(() => {});
    const sub = Linking.addEventListener('url', ({ url }) => handleUrl(url));
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <AuthContext.Provider value={{ user, role: user?.role || 'guest', isLoading, isGoogleSigningIn,
    isAuthModalVisible, authModalInitialTab,
    openAuthModal: (tab = 'login') => { setAuthModalInitialTab(tab); setIsAuthModalVisible(true); },
    closeAuthModal: () => setIsAuthModalVisible(false),
    login: (email, password) => authenticate('/auth/login', { email, password }),
    loginWithGoogle, loginWithSessionToken,
    register: (name, email, password) => authenticate('/auth/register', { name, email, password }), logout,
  }}>{children}</AuthContext.Provider>;
};
export const useAuth = () => useContext(AuthContext);
