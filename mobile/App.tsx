import { CommunityProvider } from './src/context/CommunityContext';
import React, { useEffect, useState } from 'react';
import { Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';

import { AppDataProvider } from './src/context/AppDataContext';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { LanguageProvider, useLanguage } from './src/context/LanguageContext';
import { PlacesProvider, usePlaces } from './src/context/PlacesContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { PearlBar, PearlQuickAction } from './src/components/PearlBar';
import { FadeInView } from './src/components/AnimatedUI';
import { AdminScreen } from './src/screens/AdminScreen';
import { AuthModal } from './src/screens/AuthModal';
import { HomeScreen } from './src/screens/HomeScreen';
import { ItineraryScreen } from './src/screens/ItineraryScreen';
import { Onboarding } from './src/screens/Onboarding';
import { PlaceDetailScreen } from './src/screens/PlaceDetailScreen';
import { PlannerScreen } from './src/screens/PlannerScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { SuggestPlaceModal } from './src/screens/SuggestPlaceModal';
import { VisionScreen } from './src/screens/VisionScreen';
import { MainTab, Place } from './src/types';
import { Alert } from './src/utils/dialog';

const ONBOARDING_KEY = 'vivu_onboarded_v1';

function MainApp() {
  const { isDark, theme } = useTheme();
  const { isVietnamese } = useLanguage();
  const { role, user, logout, openAuthModal, isAuthModalVisible, authModalInitialTab } = useAuth();

  const { refreshPlaces, places } = usePlaces();
  const [currentTab, setCurrentTab] = useState<MainTab>('home');
  const [plannerVisited, setPlannerVisited] = useState(false);
  const [openedPlace, setDetailPlace] = useState<Place | null>(null);
  const detailPlace = openedPlace && (places.find(p => p.id === openedPlace.id) ?? (places.length ? null : openedPlace));
  const [adminPreviewCustomerApp, setAdminPreviewCustomerApp] = useState(false);
  const [quickSuggestOpen, setQuickSuggestOpen] = useState(false);

  // null = đang đọc bộ nhớ, true = hiện onboarding, false = bỏ qua
  const [replayIntro, setReplayIntro] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState<boolean | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(ONBOARDING_KEY)
      .then((v) => setShowOnboarding(v !== 'done'))
      .catch(() => setShowOnboarding(false));
  }, []);

  const finishOnboarding = () => {
    AsyncStorage.setItem(ONBOARDING_KEY, 'done').catch(() => {});
    setShowOnboarding(false);
  };

  const isAdmin = role === 'admin';
  const adminView = isAdmin && !adminPreviewCustomerApp;

  const goTab = (tab: MainTab) => {
    setDetailPlace(null);
    if (tab === 'planner') setPlannerVisited(true);
    setCurrentTab(tab);
  };

  const handlePearlQuickAction = (action: PearlQuickAction) => {
    if (action === 'photo') {
      goTab('vision');
      return;
    }
    if (action === 'link') {
      goTab('planner');
      return;
    }
    // action === 'note': Đề xuất địa điểm mới (ảnh thật + GPS)
    if (!user) {
      Alert.alert(
        isVietnamese ? 'Cần đăng nhập' : 'Sign in required',
        isVietnamese ? 'Đăng nhập để đề xuất địa điểm mới.' : 'Please sign in to suggest a new place.',
        [
          { text: isVietnamese ? 'Để sau' : 'Later', style: 'cancel' },
          { text: isVietnamese ? 'Đăng nhập' : 'Sign In', onPress: () => openAuthModal('login') },
        ]
      );
      return;
    }
    setQuickSuggestOpen(true);
  };

  const renderBody = () => {
    if (showOnboarding === null) return <View style={{ flex: 1 }} />;
    if (showOnboarding) return <Onboarding onFinish={finishOnboarding} />;

    if (adminView) {
      return (
        <View style={styles.contentContainer}>
          <ThemeProvider storageKey="vivu.theme.admin"><AdminScreen onLogout={logout} onPreviewUserApp={() => { void refreshPlaces(); setAdminPreviewCustomerApp(true); }} /></ThemeProvider>
        </View>
      );
    }

    return (
      <>
        {isAdmin && adminPreviewCustomerApp && (
          <View style={[styles.adminBanner, { backgroundColor: theme.rose }]}>
            <View style={styles.adminBannerInfo}>
              <Ionicons name="eye" size={14} color="#fff" />
              <Text style={styles.adminBannerText}>Chế độ xem trước App Khách (Admin Preview)</Text>
            </View>
            <TouchableOpacity style={styles.adminReturnBtn} onPress={() => setAdminPreviewCustomerApp(false)}>
              <Ionicons name="arrow-back" size={12} color="#fff" />
              <Text style={styles.adminReturnBtnText}>Về Admin</Text>
            </TouchableOpacity>
          </View>
        )}

        {detailPlace && (
          <FadeInView
            triggerKey={`detail-${detailPlace.id}`}
            duration={260}
            slideOffset={14}
            style={styles.contentContainer}
          >
            <PlaceDetailScreen
              place={detailPlace}
              onBack={() => setDetailPlace(null)}
              onGoPlanner={() => goTab('planner')}
              onGoItinerary={() => goTab('itinerary')}
            />
          </FadeInView>
        )}
        <View style={detailPlace ? styles.hidden : styles.contentContainer}>
          <FadeInView
            triggerKey={`tab-${currentTab}`}
            duration={180}
            slideOffset={5}
            style={[styles.contentContainer, styles.floatingBarInset]}
          >
            {/* Keep scroll offsets and the draft in memory. Mount the planner only on first use. */}
            <View style={currentTab === 'home' ? styles.contentContainer : styles.hidden}>
              <HomeScreen
                onNavigateToPlanner={() => goTab('planner')}
                onOpenItinerary={() => goTab('itinerary')}
                onNavigateToVision={() => goTab('vision')}
                onOpenPlace={setDetailPlace}
              />
            </View>
            {plannerVisited && (
              <View style={currentTab === 'planner' ? styles.contentContainer : styles.hidden}>
                <PlannerScreen key={user?.id ?? 'guest'} onPlanGenerated={() => goTab('itinerary')} />
              </View>
            )}
            {currentTab === 'itinerary' && (
              <ItineraryScreen onNavigateToPlanner={() => goTab('planner')} onOpenPlace={setDetailPlace} />
            )}
            {currentTab === 'vision' && (
              <VisionScreen key={isVietnamese ? "vi" : "en"} onAddToItinerary={() => goTab('itinerary')} onGoPlanner={() => goTab('planner')} />
            )}
            {currentTab === 'profile' && (
              <ProfileScreen
                onNavigateToAdmin={() => setAdminPreviewCustomerApp(false)}
                onOpenPlace={setDetailPlace}
                onShowOnboarding={() => setReplayIntro(true)}
              />
            )}
          </FadeInView>
          <PearlBar
            currentTab={currentTab}
            onSelectTab={goTab}
            onQuickAction={handlePearlQuickAction}
          />
        </View>
        {quickSuggestOpen && <SuggestPlaceModal visible onClose={() => setQuickSuggestOpen(false)} />}
      </>
    );
  };

  return (
    <View style={[styles.outerContainer, { backgroundColor: isDark ? '#050B14' : '#E2E8F0' }]}>
      <SafeAreaView
        style={[
          styles.safeArea,
          {
            backgroundColor: theme.bg,
            maxWidth: Platform.OS === 'web' ? (adminView ? 1440 : 520) : undefined,
          },
        ]}
        edges={['top']}
      >
        <StatusBar style={isDark ? 'light' : 'dark'} />
        {renderBody()}
        {replayIntro && (
          <Modal animationType="fade" onRequestClose={() => setReplayIntro(false)}>
            <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.bg, alignSelf: 'center', maxWidth: 520 }]}>
              <Onboarding onFinish={() => setReplayIntro(false)} />
            </SafeAreaView>
          </Modal>
        )}
        {isAuthModalVisible && <AuthModal key={authModalInitialTab} />}
      </SafeAreaView>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <PlacesProvider>
              <CommunityProvider><AppDataProvider>
                <MainApp />
              </AppDataProvider></CommunityProvider>
            </PlacesProvider>
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  outerContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  safeArea: { flex: 1, width: '100%' },
  contentContainer: { flex: 1 },
  hidden: { display: 'none' },
  floatingBarInset: { paddingBottom: 76 },
  adminBanner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6 },
  adminBannerInfo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  adminBannerText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  adminReturnBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.25)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, gap: 4 },
  adminReturnBtnText: { color: '#fff', fontSize: 9, fontWeight: '800' },
});
