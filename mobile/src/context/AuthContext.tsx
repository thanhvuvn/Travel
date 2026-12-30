import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { inExpoGo, resumeGoogleRequest } from '../services/googleRedirect';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError, apiRequest, onInvalidSession, restoreToken, saveToken } from '../services/api';

export type UserRole = 'guest' | 'user' | 'admin';
export interface UserProfile { id: string; name: string; email: string; role: 'user' | 'admin'; }
type AuthResult = { ok: boolean; error?: string };
interface AuthContextValue {
  offlineOwner?: string;
  reconnect: () => Promise<void>;
  user: UserProfile | null;
  role: UserRole;
  isLoading: boolean;
  isGoogleSigningIn: boolean;
  isAuthModalVisible: boolean;
  authModalInitialTab: 'login' | 'register';
  openAuthModal: (tab?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  login: (email: string, password: string, otp?: string) => Promise<AuthResult>;
  loginWithGoogle: (tokens: {
    idToken?: string;
    otp?: string;
    authCode?: string;
    codeVerifier?: string;
  }) => Promise<AuthResult>;
  register: (name: string, email: string, password: string) => Promise<AuthResult>;
  logout: () => void;
}
const AuthContext = createContext<AuthContextValue>(null!);
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [offlineOwner, setOfflineOwner] = useState<string>();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [isAuthModalVisible, setIsAuthModalVisible] = useState(false);
  const [authModalInitialTab, setAuthModalInitialTab] = useState<'login' | 'register'>('login');
  const generation = useRef(0);
  useEffect(() => {
    if (user) void AsyncStorage.setItem('vivu.lastOwner', user.id).catch(() => {});
  }, [user]);
  const clearSession = () => {
    generation.current++;
    setOfflineOwner(undefined);
    void AsyncStorage.removeItem('vivu.lastOwner').catch(() => {});
    setUser(null);
    void saveToken(null).catch(() => {});
  };
  const authenticate = React.useCallback(async (path: string, body: object): Promise<AuthResult> => {
    const version = ++generation.current;
    try {
      const result = await apiRequest<{ token?: string; user: UserProfile }>(path, { method: 'POST', body: JSON.stringify(body) });
      if (version !== generation.current) return { ok: false, error: 'Yêu cầu đã hủy.' };
      if (Platform.OS !== 'web' && !result.token) throw new Error('Phiên không hợp lệ.');
      await saveToken(Platform.OS === 'web' ? 'cookie' : result.token!);
      setUser(result.user);
      setIsAuthModalVisible(false);
      return { ok: true };
    } catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Không thể đăng nhập.' }; }
  }, []);
  useEffect(() => {
    let mounted = true;
    const version = generation.current;
    onInvalidSession(clearSession);
    (async () => {
      try {
        const token = await restoreToken();
        if (!token && inExpoGo && mounted) {
          const pending = await resumeGoogleRequest(await Linking.getInitialURL());
          if (pending && mounted && version === generation.current) {
            const result = await authenticate('/auth/google', pending);
            if (!result.ok && mounted) setIsAuthModalVisible(true);
            return;
          }
        }
        if (token) {
          const profile = await apiRequest<UserProfile>('/auth/me');
          if (mounted && version === generation.current) setUser(profile);
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 0) {
          const id = await AsyncStorage.getItem('vivu.lastOwner').catch(() => null);
          if (id && mounted && version === generation.current) setOfflineOwner(id);
        }
      }
      finally { if (mounted) setIsLoading(false); }
    })();
    return () => { mounted = false; onInvalidSession(undefined); };
  }, [authenticate]);
  const reconnect = React.useCallback(async () => {
    if (!offlineOwner || user) return;
    const version = generation.current;
    try {
      const profile = await apiRequest<UserProfile>('/auth/me');
      if (version === generation.current && profile.id === offlineOwner) {
        setUser(profile);
        setOfflineOwner(undefined);
      }
    } catch { /* Continue using the local itinerary until the session can be verified. */ }
  }, [offlineOwner, user]);
  useEffect(() => {
    if (!offlineOwner || user) return;
    const timer = setInterval(reconnect, 20000);
    if (Platform.OS === 'web') window.addEventListener('online', reconnect);
    return () => {
      clearInterval(timer);
      if (Platform.OS === 'web') window.removeEventListener('online', reconnect);
    };
  }, [offlineOwner, user, reconnect]);
  const loginWithGoogle: AuthContextValue['loginWithGoogle'] = async tokens => {
    setIsGoogleSigningIn(true);
    try { return await authenticate('/auth/google', tokens); }
    finally { setIsGoogleSigningIn(false); }
  };
  const logout = () => {
    void apiRequest('/auth/logout', { method: 'POST', timeoutMs: 5000 }).catch(() => {});
    clearSession();
  };
  return <AuthContext.Provider value={{ reconnect, offlineOwner: user ? undefined : offlineOwner, user, role: user?.role || 'guest', isLoading, isGoogleSigningIn,
    isAuthModalVisible, authModalInitialTab,
    openAuthModal: (tab = 'login') => { setAuthModalInitialTab(tab); setIsAuthModalVisible(true); },
    closeAuthModal: () => setIsAuthModalVisible(false),
    login: (email, password, otp) => authenticate('/auth/login', { email, password, otp }),
    loginWithGoogle,
    register: (name, email, password) => authenticate('/auth/register', { name, email, password }), logout,
  }}>{children}</AuthContext.Provider>;
};
export const useAuth = () => useContext(AuthContext);
