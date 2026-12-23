import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { MainTab } from '../types';

export type PearlQuickAction = 'photo' | 'note' | 'link';

export interface PearlBarProps {
  currentTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  onQuickAction: (action: PearlQuickAction) => void;
}

interface TabDef {
  key: MainTab;
  label: string;
  compactLabel: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}

interface QuickActionDef {
  key: PearlQuickAction;
  label: string;
  hint: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
}

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const PEARL_EASING = Easing.bezier(0.21, 1.25, 0.31, 1);
const TIMINGS = {
  press: 220,
  lens: 280,
  menu: 300,
  bubble: 360,
} as const;

export const PearlBar: React.FC<PearlBarProps> = ({
  currentTab,
  onSelectTab,
  onQuickAction,
}) => {
  const { theme, isDark } = useTheme();
  const { isVietnamese, t } = useLanguage();
  const { width: windowWidth } = useWindowDimensions();

  const isCompact = windowWidth <= 380;
  const barMaxWidth = Math.min(440, windowWidth - 20);

  const [reducedMotion, setReducedMotion] = useState(() => Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [plusOpen, setPlusOpen] = useState(false);
  const [trackWidth, setTrackWidth] = useState(0);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  const tabs: TabDef[] = useMemo(
    () => [
      {
        key: 'home',
        label: t('tab_home'),
        compactLabel: isVietnamese ? 'Khám phá' : 'Explore',
        icon: 'compass-outline',
        activeIcon: 'compass',
      },
      {
        key: 'planner',
        label: t('tab_planner'),
        compactLabel: isVietnamese ? 'Tạo lịch' : 'Plan',
        icon: 'sparkles-outline',
        activeIcon: 'sparkles',
      },
      {
        key: 'itinerary',
        label: t('tab_itinerary'),
        compactLabel: isVietnamese ? 'Lịch trình' : 'Trip',
        icon: 'map-outline',
        activeIcon: 'map',
      },
      {
        key: 'vision',
        label: t('tab_vision'),
        compactLabel: isVietnamese ? 'Quét AI' : 'Scan',
        icon: 'camera-outline',
        activeIcon: 'camera',
      },
      {
        key: 'profile',
        label: t('tab_profile'),
        compactLabel: isVietnamese ? 'Cá nhân' : 'Profile',
        icon: 'person-outline',
        activeIcon: 'person',
      },
    ],
    [isVietnamese, t]
  );

  const quickActions: QuickActionDef[] = useMemo(
    () => [
      {
        key: 'photo',
        label: isVietnamese ? 'Quét ảnh AI' : 'Scan Photo',
        hint: isVietnamese ? 'Nhận diện đặc sản' : 'Identify dish',
        icon: 'camera',
        accent: '#7C3AED',
      },
      {
        key: 'note',
        label: isVietnamese ? 'Đề xuất quán' : 'Suggest Spot',
        hint: isVietnamese ? 'Gửi ảnh thật + GPS' : 'Real photo + GPS',
        icon: 'create',
        accent: '#2563EB',
      },
      {
        key: 'link',
        label: isVietnamese ? 'Lập lịch nhanh' : 'Quick Plan',
        hint: isVietnamese ? 'AI 5 bước' : '5-step AI plan',
        icon: 'link',
        accent: '#059669',
      },
    ],
    [isVietnamese]
  );

  const activeIndex = Math.max(
    0,
    tabs.findIndex((item) => item.key === currentTab)
  );
  const slotWidth = trackWidth > 0 ? trackWidth / tabs.length : 0;

  // Animated values for the refracting lens & expandable plus bubble
  const [lensX] = React.useState(() => new Animated.Value(0));
  const [lensStretch] = React.useState(() => new Animated.Value(1));
  const [plusAnim] = React.useState(() => new Animated.Value(0));
  const hasMeasuredRef = useRef(false);

  // Respect system reduced motion preference
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted && Platform.OS !== 'web') setReducedMotion(enabled);
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setReducedMotion(enabled);
    });

    let mq: MediaQueryList | undefined;
    const onMqChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      mq.addEventListener?.('change', onMqChange);
    }

    return () => {
      mounted = false;
      sub.remove();
      mq?.removeEventListener?.('change', onMqChange);
    };
  }, []);

  // Carry the refracting lens smoothly across the bar when active tab changes
  useEffect(() => {
    if (slotWidth <= 0) return;
    const targetX = activeIndex * slotWidth;
    if (!hasMeasuredRef.current || reducedMotion) {
      hasMeasuredRef.current = true;
      lensX.setValue(targetX);
      lensStretch.setValue(1);
      return;
    }

    Animated.parallel([
      Animated.timing(lensX, {
        toValue: targetX,
        duration: TIMINGS.lens,
        easing: PEARL_EASING,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.sequence([
        Animated.timing(lensStretch, {
          toValue: 1.12,
          duration: Math.round(TIMINGS.lens * 0.42),
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(lensStretch, {
          toValue: 1,
          duration: Math.round(TIMINGS.lens * 0.58),
          easing: PEARL_EASING,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    ]).start();
  }, [activeIndex, slotWidth, reducedMotion, lensX, lensStretch]);

  // Expand / collapse the plus bubble
  useEffect(() => {
    if (reducedMotion) {
      plusAnim.setValue(plusOpen ? 1 : 0);
      return;
    }
    Animated.timing(plusAnim, {
      toValue: plusOpen ? 1 : 0,
      duration: plusOpen ? TIMINGS.bubble : TIMINGS.menu,
      easing: PEARL_EASING,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [plusOpen, reducedMotion, plusAnim]);

  // Close expanded bubble on Escape key on Web
  useEffect(() => {
    if (Platform.OS !== 'web' || !plusOpen || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPlusOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [plusOpen]);

  const handleTrackLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - trackWidth) > 0.5) {
      setTrackWidth(w);
    }
  };

  const handleTabKeyDown = (e: unknown, idx: number) => {
    if (Platform.OS !== 'web') return;
    const key = (e as { nativeEvent?: { key?: string } })?.nativeEvent?.key;
    if (key === 'ArrowRight') {
      const next = tabs[(idx + 1) % tabs.length];
      onSelectTab(next.key);
    } else if (key === 'ArrowLeft') {
      const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
      onSelectTab(prev.key);
    }
  };

  // Liquid Glass palette from Pearl Bar spec
  const glassSurface = isDark ? 'rgba(15, 23, 42, 0.78)' : '#ffffffa6';
  const glassBorder = isDark ? 'rgba(255, 255, 255, 0.22)' : '#fffffff0';
  const glassInnerRim = isDark ? 'rgba(255, 255, 255, 0.08)' : '#ffffff35';
  const lensBg = isDark ? 'rgba(37, 99, 235, 0.34)' : '#ffffff8a';
  const lensBorder = isDark ? 'rgba(147, 197, 253, 0.55)' : '#fffffff0';
  const activeColor = isDark ? '#93C5FD' : theme.primary;
  const idleColor = isDark ? '#94A3B8' : '#475569';

  const webGlassStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(24px) saturate(185%)',
          WebkitBackdropFilter: 'blur(24px) saturate(185%)',
          boxShadow: isDark
            ? '0 14px 36px rgba(2, 6, 23, 0.55), inset 0 1px 0 rgba(255,255,255,0.22)'
            : '0 14px 34px rgba(15, 23, 42, 0.14), inset 0 1.5px 0 #fffffff0, inset 0 -1px 0 #ffffff35',
        } as unknown as ViewStyle)
      : {
          elevation: 10,
          shadowColor: '#0F172A',
          shadowOpacity: isDark ? 0.45 : 0.14,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
        };

  const plusRotate = plusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '45deg'],
  });

  const bubbleSize = isCompact ? 46 : 52;

  return (
    <View style={styles.outerWrap} pointerEvents="box-none">
      {/* Backdrop tap-to-close when plus menu is expanded */}
      {plusOpen && (
        <Pressable
          style={styles.dismissBackdrop}
          accessibilityLabel={isVietnamese ? 'Đóng menu nhanh' : 'Close quick actions'}
          onPress={() => setPlusOpen(false)}
        />
      )}

      <View style={[styles.stage, { maxWidth: barMaxWidth }]} pointerEvents="box-none">
        {/* Expanded Plus Menu (Photo / Note / Link) */}
        {plusOpen && (
          <View style={styles.quickMenuAnchor} pointerEvents="box-none">
            {quickActions.map((act, index) => {
              const offset = (quickActions.length - index) * 4;
              const translateY = plusAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [18 + offset, 0],
              });
              const scale = plusAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0.82, 1],
              });
              return (
                <Animated.View
                  key={act.key}
                  style={{
                    opacity: plusAnim,
                    transform: [{ translateY }, { scale }],
                  }}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${act.label} — ${act.hint}`}
                    onPress={() => {
                      setPlusOpen(false);
                      onQuickAction(act.key);
                    }}
                    onFocus={() => setFocusedKey(`qa-${act.key}`)}
                    onBlur={() => setFocusedKey(null)}
                    style={({ pressed }) => [
                      styles.quickPill,
                      webGlassStyle,
                      {
                        backgroundColor: isDark ? 'rgba(15, 23, 42, 0.92)' : '#fffffff0',
                        borderColor: glassBorder,
                        transform: [{ scale: pressed ? 0.96 : 1 }],
                      },
                      focusedKey === `qa-${act.key}` && styles.focusRing,
                    ]}
                  >
                    <View style={[styles.quickIconBadge, { backgroundColor: `${act.accent}1A` }]}>
                      <Ionicons name={act.icon} size={16} color={act.accent} />
                    </View>
                    <View>
                      <Text style={[styles.quickTitle, { color: theme.text }]}>{act.label}</Text>
                      <Text style={[styles.quickHint, { color: theme.textSub }]}>{act.hint}</Text>
                    </View>
                  </Pressable>
                </Animated.View>
              );
            })}
          </View>
        )}

        {/* Main Row: Pearl Pill Bar + Expandable Plus Bubble */}
        <View style={styles.barRow}>
          <View
            accessibilityRole="tablist"
            accessibilityLabel={isVietnamese ? 'Thanh điều hướng chính' : 'Primary navigation'}
            style={[
              styles.pearlPill,
              webGlassStyle,
              {
                backgroundColor: glassSurface,
                borderColor: glassBorder,
                paddingHorizontal: isCompact ? 4 : 6,
              },
            ]}
          >
            {/* Subtle specular rim inside pill */}
            <View
              pointerEvents="none"
              style={[styles.innerRim, { borderColor: glassInnerRim }]}
            />

            <View style={styles.tabsTrack} onLayout={handleTrackLayout}>
              {/* Refracting Lens Indicator */}
              {slotWidth > 0 && (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.lens,
                    {
                      width: slotWidth,
                      backgroundColor: lensBg,
                      borderColor: lensBorder,
                      transform: [{ translateX: lensX }, { scaleX: lensStretch }],
                    },
                    Platform.OS === 'web'
                      ? ({
                          boxShadow: isDark
                            ? '0 4px 14px rgba(37, 99, 235, 0.35), inset 0 1px 0 rgba(255,255,255,0.28)'
                            : '0 6px 16px rgba(15, 23, 42, 0.10), inset 0 1.5px 0 #fffffff0, inset 0 -2px 6px #ffffff29',
                        } as unknown as ViewStyle)
                      : null,
                  ]}
                >
                  {/* Top refraction gleam */}
                  <View
                    style={[
                      styles.lensGleam,
                      { backgroundColor: isDark ? 'rgba(255,255,255,0.16)' : '#ffffff8a' },
                    ]}
                  />
                </Animated.View>
              )}

              {tabs.map((tab, idx) => {
                const isActive = tab.key === currentTab;
                const isFocused = focusedKey === tab.key;
                return (
                  <Pressable
                    key={tab.key}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: isActive }}
                    accessibilityLabel={tab.label}
                    onPress={() => {
                      setPlusOpen(false);
                      onSelectTab(tab.key);
                    }}
                    onFocus={() => setFocusedKey(tab.key)}
                    onBlur={() => setFocusedKey(null)}
                    onKeyDown={(e: unknown) => handleTabKeyDown(e, idx)}
                    style={({ pressed }) => [
                      styles.tabBtn,
                      { opacity: pressed ? 0.8 : 1 },
                      isFocused && styles.focusRing,
                    ]}
                  >
                    <Ionicons
                      name={isActive ? tab.activeIcon : tab.icon}
                      size={isCompact ? 19 : 21}
                      color={isActive ? activeColor : idleColor}
                    />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.tabLabel,
                        {
                          fontSize: isCompact ? 9.5 : 10.5,
                          color: isActive ? activeColor : idleColor,
                          fontWeight: isActive ? '800' : '600',
                        },
                      ]}
                    >
                      {isCompact ? tab.compactLabel : tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Expandable Plus Bubble */}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: plusOpen }}
            accessibilityLabel={
              plusOpen
                ? isVietnamese
                  ? 'Đóng menu tác vụ nhanh'
                  : 'Close quick actions menu'
                : isVietnamese
                ? 'Mở tác vụ nhanh: Quét ảnh, Đề xuất quán, Lập lịch'
                : 'Open quick actions: Photo, Suggest, Plan'
            }
            onPress={() => setPlusOpen((prev) => !prev)}
            onFocus={() => setFocusedKey('plus-bubble')}
            onBlur={() => setFocusedKey(null)}
            style={({ pressed }) => [
              styles.plusBubble,
              webGlassStyle,
              {
                width: bubbleSize,
                height: bubbleSize,
                borderRadius: 64,
                backgroundColor: plusOpen
                  ? theme.primary
                  : isDark
                  ? 'rgba(30, 41, 59, 0.88)'
                  : '#ffffffa6',
                borderColor: plusOpen ? theme.primaryLight : glassBorder,
                transform: [{ scale: pressed ? 0.92 : 1 }],
              },
              focusedKey === 'plus-bubble' && styles.focusRing,
            ]}
          >
            <Animated.View style={{ transform: [{ rotate: plusRotate }] }}>
              <Ionicons
                name="add"
                size={26}
                color={plusOpen ? '#FFFFFF' : activeColor}
              />
            </Animated.View>
          </Pressable>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: Platform.OS === 'ios' ? 14 : 10,
    alignItems: 'center',
    zIndex: 50,
  },
  dismissBackdrop: {
    position: 'absolute',
    top: -2000,
    bottom: -200,
    left: -2000,
    right: -2000,
    backgroundColor: 'transparent',
  },
  stage: {
    width: '100%',
    paddingHorizontal: 10,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pearlPill: {
    flex: 1,
    height: 60,
    borderRadius: 80,
    borderWidth: 1.25,
    paddingVertical: 5,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  innerRim: {
    position: 'absolute',
    top: 1,
    bottom: 1,
    left: 1,
    right: 1,
    borderRadius: 80,
    borderWidth: 1,
  },
  tabsTrack: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  lens: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 64,
    borderWidth: 1,
    overflow: 'hidden',
  },
  lensGleam: {
    height: 12,
    marginHorizontal: 8,
    marginTop: 3,
    borderRadius: 99,
  },
  tabBtn: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: 64,
  },
  tabLabel: {
    letterSpacing: -0.2,
  },
  plusBubble: {
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickMenuAnchor: {
    position: 'absolute',
    right: 10,
    bottom: 70,
    alignItems: 'flex-end',
    gap: 8,
    zIndex: 60,
  },
  quickPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 64,
    borderWidth: 1,
    minWidth: 196,
  },
  quickIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTitle: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  quickHint: {
    fontSize: 10,
    fontWeight: '500',
  },
  focusRing: {
    outlineStyle: 'solid',
    outlineWidth: 2,
    outlineColor: '#2563EB',
  } as unknown as ViewStyle,
});
