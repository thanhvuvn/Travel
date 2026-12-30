import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import * as Google from 'expo-auth-session/providers/google';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { Alert } from '../utils/dialog';
import { forgetGoogleRequest, googleRedirectUri, inExpoGo, readGoogleCode, rememberGoogleRequest } from '../services/googleRedirect';

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_WEB_CLIENT_ID = (process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || '').trim();
const GOOGLE_ANDROID_CLIENT_ID = (process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || GOOGLE_WEB_CLIENT_ID).trim();
const GOOGLE_IOS_CLIENT_ID = (process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || GOOGLE_WEB_CLIENT_ID).trim();
const SUPABASE_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL || '').trim().replace(/\/$/, '');

type AuthMode = 'login' | 'register' | 'forgot';

export const AuthModal: React.FC = () => {
  const { isAuthModalVisible, isGoogleSigningIn } = useAuth();
  return isAuthModalVisible || isGoogleSigningIn ? <AuthForm /> : null;
};

const AuthForm: React.FC = () => {
  const { theme } = useTheme();
  const { isVietnamese } = useLanguage();
  const {
    user,
    isAuthModalVisible,
    isGoogleSigningIn,
    authModalInitialTab,
    closeAuthModal,
    login,
    loginWithGoogle,
    register,
    isLoading,
  } = useAuth();

  const [submitting, setSubmitting] = useState(false);
  const [mode, setMode] = useState<AuthMode>(authModalInitialTab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [googleRequest, , promptGoogleAsync] = Google.useIdTokenAuthRequest({
    shouldAutoExchangeCode: false,
    webClientId: GOOGLE_WEB_CLIENT_ID || 'unconfigured-web-client-id',
    androidClientId: GOOGLE_ANDROID_CLIENT_ID || 'unconfigured-android-client-id',
    iosClientId: GOOGLE_IOS_CLIENT_ID || 'unconfigured-ios-client-id',
  });

  useEffect(() => {
    if (user && isAuthModalVisible) {
      closeAuthModal();
    }
  }, [user, isAuthModalVisible, closeAuthModal]);


  const handleGooglePress = async () => {
    if (submitting || isLoading) return;
    setErrorMsg('');

    if (Platform.OS !== 'web' && SUPABASE_URL) {
      try {
        setSubmitting(true);
        const randomBytes = Crypto.getRandomBytes(32);
        const codeVerifier = Array.from(randomBytes)
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');

        const digestB64 = await Crypto.digestStringAsync(
          Crypto.CryptoDigestAlgorithm.SHA256,
          codeVerifier,
          { encoding: Crypto.CryptoEncoding.BASE64 }
        );
        const codeChallenge = digestB64
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '');

        const redirectUri = googleRedirectUri();
        if (!SUPABASE_URL.startsWith('https://')) throw new Error();
        const authUrl = `${SUPABASE_URL}/auth/v1/authorize?provider=google&code_challenge=${encodeURIComponent(codeChallenge)}&code_challenge_method=s256&redirect_to=${encodeURIComponent(redirectUri)}`;
        if (inExpoGo) await rememberGoogleRequest(codeVerifier);
        const response = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);
        if (response.type !== 'success') return;
        const authCode = readGoogleCode(response.url, redirectUri);
        if (!authCode) throw new Error();
        const result = await loginWithGoogle({authCode, codeVerifier, otp});
        if (!result.ok && result.error) setErrorMsg(result.error);
      } catch {
        setErrorMsg(
          isVietnamese
            ? 'Không thể mở đăng nhập Google. Vui lòng thử lại.'
            : 'Could not open Google Sign-In. Please try again.'
        );
      } finally {
        if (inExpoGo) await forgetGoogleRequest().catch(() => {});
        setSubmitting(false);
      }
      return;
    }

    if (!GOOGLE_WEB_CLIENT_ID) {
      setErrorMsg(
        isVietnamese
          ? 'Chưa cấu hình EXPO_PUBLIC_GOOGLE_CLIENT_ID trong mobile/.env để mở đăng nhập Google.'
          : 'EXPO_PUBLIC_GOOGLE_CLIENT_ID is not configured in mobile/.env.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const response = await promptGoogleAsync();
      if (response.type === 'success') {
        let idToken = response.params.id_token || response.authentication?.idToken;
        if (!idToken && response.params.code && googleRequest?.codeVerifier) {
          const exchanged = await AuthSession.exchangeCodeAsync({
            clientId: googleRequest.clientId, redirectUri: googleRequest.redirectUri,
            code: response.params.code, extraParams: {code_verifier: googleRequest.codeVerifier},
          }, Google.discovery);
          idToken = exchanged.idToken;
        }
        if (!idToken) return setErrorMsg('Không nhận được mã xác thực Google.');
        const result = await loginWithGoogle({idToken, otp});
        if (!result.ok && result.error) setErrorMsg(result.error);
      } else if (response.type === 'error') setErrorMsg('Đăng nhập Google thất bại.');
    } catch { setErrorMsg('Không thể đăng nhập Google.'); }
    finally { setSubmitting(false); }
  };

  const handleSubmit = async () => {
    if (submitting || isLoading) return;
    setSubmitting(true);
    try {
    setErrorMsg('');

    if (mode === 'login') {
      const res = await login(email, password, otp);
      if (!res.ok && res.error) {
        setErrorMsg(res.error);
      }
    } else if (mode === 'register') {
      if (password !== confirmPassword) {
        setErrorMsg(isVietnamese ? 'Mật khẩu xác nhận không khớp.' : 'Passwords do not match.');
        return;
      }
      const res = await register(name, email, password);
      if (!res.ok && res.error) {
        setErrorMsg(res.error);
      }
    } else if (mode === 'forgot') {
      if (!email.trim() || !email.includes('@')) {
        setErrorMsg(
          isVietnamese
            ? 'Vui lòng nhập email hợp lệ để khôi phục mật khẩu.'
            : 'Please enter a valid email address.'
        );
        return;
      }
      Alert.alert(
        isVietnamese ? 'Chưa hỗ trợ' : 'Not available',
        isVietnamese
          ? 'Chức năng khôi phục mật khẩu chưa được triển khai. Liên hệ quản trị viên.'
          : 'Password reset is not enabled yet. Please contact an administrator.'
      );
      setMode('login');
    }
    } finally { setSubmitting(false); }
  };

  return (
    <>
    <Modal
      visible={isGoogleSigningIn && !user}
      animationType="fade"
      transparent
    >
      <View style={styles.googleLoadingOverlay}>
        <View style={[styles.googleLoadingCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={[styles.googleLoadingTitle, { color: theme.text }]}>
            {isVietnamese ? 'Đang đăng nhập Google...' : 'Signing in with Google...'}
          </Text>
          <Text style={[styles.googleLoadingSub, { color: theme.textMuted }]}>
            {isVietnamese ? 'Đang đồng bộ tài khoản của bạn' : 'Syncing your account'}
          </Text>
        </View>
      </View>
    </Modal>
    <Modal
      visible={isAuthModalVisible && !user && !isGoogleSigningIn}
      animationType="slide"
      transparent
      onRequestClose={closeAuthModal}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          {/* Close Button */}
          <TouchableOpacity
            style={[styles.closeBtn, { backgroundColor: theme.bg }]}
            onPress={closeAuthModal}
          >
            <Ionicons name="close" size={20} color={theme.textMuted} />
          </TouchableOpacity>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Brand Header */}
            <View style={styles.brandHeader}>
              <View style={[styles.logoBox, { backgroundColor: theme.primary }]}>
                <Ionicons name="compass" size={28} color="#fff" />
              </View>
              <Text style={[styles.brandTitle, { color: theme.text }]}>
                Vivu AI Travel
              </Text>
              <Text style={[styles.brandSub, { color: theme.textMuted }]}>
                {mode === 'login'
                  ? isVietnamese
                    ? 'Đăng nhập để lưu lịch trình & đồng bộ dữ liệu'
                    : 'Sign in to save trips & sync your data'
                  : mode === 'register'
                  ? isVietnamese
                    ? 'Tạo tài khoản mới để trải nghiệm đầy đủ chức năng'
                    : 'Create an account to unlock all features'
                  : isVietnamese
                  ? 'Nhập email của bạn để đặt lại mật khẩu'
                  : 'Enter your email to reset your password'}
              </Text>
            </View>

            {/* Mode Tabs (Login / Register) */}
            {mode !== 'forgot' && (
              <View style={[styles.tabSwitcher, { backgroundColor: theme.bg }]}>
                <TouchableOpacity
                  style={[
                    styles.tabBtn,
                    mode === 'login' && { backgroundColor: theme.primary },
                  ]}
                  onPress={() => {
                    setMode('login');
                    setErrorMsg('');
                  }}
                >
                  <Text
                    style={[
                      styles.tabText,
                      { color: mode === 'login' ? '#fff' : theme.textMuted },
                    ]}
                  >
                    {isVietnamese ? 'Đăng nhập' : 'Sign In'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.tabBtn,
                    mode === 'register' && { backgroundColor: theme.primary },
                  ]}
                  onPress={() => {
                    setMode('register');
                    setErrorMsg('');
                  }}
                >
                  <Text
                    style={[
                      styles.tabText,
                      { color: mode === 'register' ? '#fff' : theme.textMuted },
                    ]}
                  >
                    {isVietnamese ? 'Đăng ký' : 'Sign Up'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Error Alert */}
            {errorMsg ? (
              <View style={[styles.errorBox, { backgroundColor: theme.roseLight }]}>
                <Ionicons name="alert-circle" size={16} color={theme.rose} />
                <Text style={[styles.errorText, { color: theme.rose }]}>{errorMsg}</Text>
              </View>
            ) : null}

            {/* Form Inputs */}
            <View style={styles.form}>
              {mode === 'register' && (
                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                    {isVietnamese ? 'Họ và tên' : 'Full name'}
                  </Text>
                  <View
                    style={[
                      styles.inputWrap,
                      { backgroundColor: theme.inputBg, borderColor: theme.border },
                    ]}
                  >
                    <Ionicons name="person-outline" size={17} color={theme.textSub} />
                    <TextInput
                      style={[styles.input, { color: theme.inputText }]}
                      placeholder={isVietnamese ? 'VD: Nguyễn Văn A' : 'e.g. Alex Nguyen'}
                      placeholderTextColor={theme.textSub}
                      value={name}
                      onChangeText={setName}
                    />
                  </View>
                </View>
              )}

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                  Email
                </Text>
                <View
                  style={[
                    styles.inputWrap,
                    { backgroundColor: theme.inputBg, borderColor: theme.border },
                  ]}
                >
                  <Ionicons name="mail-outline" size={17} color={theme.textSub} />
                  <TextInput
                    style={[styles.input, { color: theme.inputText }]}
                    placeholder="email@example.com"
                    placeholderTextColor={theme.textSub}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={email}
                    onChangeText={setEmail}
                  />
                </View>
              </View>

              {mode !== 'forgot' && (
                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                    {isVietnamese ? 'Mật khẩu' : 'Password'}
                  </Text>
                  <View
                    style={[
                      styles.inputWrap,
                      { backgroundColor: theme.inputBg, borderColor: theme.border },
                    ]}
                  >
                    <Ionicons name="lock-closed-outline" size={17} color={theme.textSub} />
                    <TextInput
                      style={[styles.input, { color: theme.inputText }]}
                      placeholder={mode === 'register' ? (isVietnamese ? 'Tối thiểu 8 ký tự' : 'At least 8 characters') : (isVietnamese ? 'Nhập mật khẩu' : 'Enter password')}
                      placeholderTextColor={theme.textSub}
                      secureTextEntry={!showPassword}
                      value={password}
                      onChangeText={setPassword}
                    />
                    <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={18}
                        color={theme.textSub}
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {mode === 'login' && (
                <TextInput style={[styles.inputGroup, {color:theme.text, paddingVertical:10}]}
                  placeholder={isVietnamese ? 'Mã xác thực admin (nếu đã bật)' : 'Admin code (if enabled)'}
                  placeholderTextColor={theme.textSub} keyboardType="number-pad" maxLength={6}
                  autoComplete="one-time-code" value={otp} onChangeText={setOtp} />
              )}

              {mode === 'register' && (
                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: theme.textMuted }]}>
                    {isVietnamese ? 'Xác nhận mật khẩu' : 'Confirm password'}
                  </Text>
                  <View
                    style={[
                      styles.inputWrap,
                      { backgroundColor: theme.inputBg, borderColor: theme.border },
                    ]}
                  >
                    <Ionicons name="shield-checkmark-outline" size={17} color={theme.textSub} />
                    <TextInput
                      style={[styles.input, { color: theme.inputText }]}
                      placeholder={isVietnamese ? 'Nhập lại mật khẩu' : 'Re-enter password'}
                      placeholderTextColor={theme.textSub}
                      secureTextEntry={!showPassword}
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                    />
                  </View>
                </View>
              )}

              {mode === 'login' && (
                <TouchableOpacity
                  style={styles.forgotLink}
                  onPress={() => {
                    setMode('forgot');
                    setErrorMsg('');
                  }}
                >
                  <Text style={[styles.forgotText, { color: theme.primaryLight }]}>
                    {isVietnamese ? 'Quên mật khẩu?' : 'Forgot password?'}
                  </Text>
                </TouchableOpacity>
              )}

              {/* Submit Button */}
              <TouchableOpacity
                style={[styles.submitBtn, { backgroundColor: theme.primary }]}
                disabled={submitting || isLoading}
                onPress={handleSubmit}
                activeOpacity={0.85}
              >
                <Text style={styles.submitBtnText}>
                  {mode === 'login'
                    ? isVietnamese ? 'Đăng Nhập' : 'Sign In'
                    : mode === 'register'
                    ? isVietnamese ? 'Tạo Tài Khoản' : 'Create Account'
                    : isVietnamese ? 'Gửi Yêu Cầu Khôi Phục' : 'Send Reset Link'}
                </Text>
              </TouchableOpacity>

              {mode === 'forgot' && (
                <TouchableOpacity
                  style={styles.backToLoginBtn}
                  onPress={() => setMode('login')}
                >
                  <Text style={[styles.backToLoginText, { color: theme.textMuted }]}>
                    {isVietnamese ? '← Quay lại Đăng nhập' : '← Back to Sign In'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Divider & Google Sign-In */}
            {mode !== 'forgot' && (
              <>
                <View style={styles.dividerRow}>
                  <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
                  <Text style={[styles.dividerText, { color: theme.textSub }]}>
                    {isVietnamese ? 'HOẶC' : 'OR'}
                  </Text>
                  <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
                </View>

                <TouchableOpacity
                  style={[
                    styles.googleBtn,
                    {
                      backgroundColor: theme.inputBg,
                      borderColor: theme.border,
                      opacity: submitting || isLoading ? 0.65 : 1,
                    },
                  ]}
                  disabled={submitting || isLoading || (Boolean(GOOGLE_WEB_CLIENT_ID) && !googleRequest)}
                  onPress={handleGooglePress}
                  activeOpacity={0.85}
                >
                  <View style={styles.googleBadge}>
                    <Ionicons name="logo-google" size={15} color="#EA4335" />
                  </View>
                  <Text style={[styles.googleBtnText, { color: theme.text }]}>
                    {mode === 'login'
                      ? isVietnamese ? 'Đăng nhập với Google' : 'Sign in with Google'
                      : isVietnamese ? 'Đăng ký nhanh với Google' : 'Sign up with Google'}
                  </Text>
                </TouchableOpacity>
              </>
            )}

            {/* Continue as Guest */}
            <TouchableOpacity style={styles.guestBtn} onPress={closeAuthModal}>
              <Text style={[styles.guestBtnText, { color: theme.textMuted }]}>
                {isVietnamese
                  ? 'Đóng cửa sổ và tiếp tục trải nghiệm →'
                  : 'Close and continue as Guest →'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  googleLoadingOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  googleLoadingCard: {
    width: '100%',
    maxWidth: 260,
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 6,
  },
  googleLoadingTitle: {
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 4,
  },
  googleLoadingSub: {
    fontSize: 12,
    textAlign: 'center',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    maxHeight: '92%',
    paddingTop: 14,
  },
  closeBtn: {
    position: 'absolute',
    top: 14,
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 28,
  },
  brandHeader: {
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 14,
  },
  logoBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  brandTitle: {
    fontSize: 19,
    fontWeight: '800',
  },
  brandSub: {
    fontSize: 11,
    textAlign: 'center',
    marginTop: 3,
    paddingHorizontal: 16,
  },
  quickDemoCard: {
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  quickDemoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  quickDemoTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  quickDemoDesc: {
    fontSize: 10,
    marginBottom: 10,
  },
  quickDemoBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickDemoBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 2,
  },
  quickDemoBtnText: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  quickDemoBadge: {
    fontSize: 8,
    fontWeight: '600',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 12,
    gap: 10,
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 14,
    height: 46,
    paddingHorizontal: 16,
    gap: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  googleBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  tabSwitcher: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    marginBottom: 14,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 11,
    alignItems: 'center',
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    gap: 8,
    marginBottom: 12,
  },
  errorText: {
    fontSize: 11,
    fontWeight: '600',
    flex: 1,
  },
  form: {
    gap: 11,
  },
  inputGroup: {
    gap: 5,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 12,
  },
  forgotLink: {
    alignSelf: 'flex-end',
  },
  forgotText: {
    fontSize: 11,
    fontWeight: '600',
  },
  submitBtn: {
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  submitBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
  backToLoginBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  backToLoginText: {
    fontSize: 12,
    fontWeight: '600',
  },
  guestBtn: {
    marginTop: 14,
    alignItems: 'center',
    paddingVertical: 6,
  },
  guestBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
