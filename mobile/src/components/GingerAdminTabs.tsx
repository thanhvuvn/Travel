import React, { useEffect, useRef, useState } from 'react';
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
import { useTheme } from '../context/ThemeContext';

export type AdminTabKey = 'places' | 'users' | 'reviews' | 'overview';

export interface GingerAdminTabItem {
  key: AdminTabKey;
  label: string;
  compactLabel: string;
  icon: keyof typeof Ionicons.glyphMap;
  badgeCount?: number;
  accentColor: string;
}

export interface GingerAdminTabsProps {
  activeTab: AdminTabKey;
  totalModeration: number;
  onSelectTab: (tab: AdminTabKey) => void;
}

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const GINGER_EASING = Easing.bezier(0.3, 1.4, 0.4, 1);
const TIMINGS = {
  press: 250,
  slide: 480,
  gleam: 550,
} as const;

export const GingerAdminTabs: React.FC<GingerAdminTabsProps> = ({
  activeTab,
  totalModeration,
  onSelectTab,
}) => {
  const { theme, isDark } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const isCompact = windowWidth <= 400;

  const [trackWidth, setTrackWidth] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  const tabs: GingerAdminTabItem[] = [
    {
      key: 'places',
      label: 'Địa điểm',
      compactLabel: 'Địa điểm',
      icon: 'location',
      accentColor: theme.primary,
    },
    {
      key: 'users',
      label: 'Người dùng',
      compactLabel: 'Tài khoản',
      icon: 'people',
      accentColor: theme.emerald,
    },
    {
      key: 'reviews',
      label: totalModeration > 0 ? `Duyệt (${totalModeration})` : 'Duyệt',
      compactLabel: totalModeration > 0 ? `Duyệt(${totalModeration})` : 'Duyệt',
      icon: 'shield-checkmark',
      badgeCount: totalModeration,
      accentColor: theme.amber,
    },
    {
      key: 'overview',
      label: 'Thống kê',
      compactLabel: 'Thống kê',
      icon: 'stats-chart',
      accentColor: '#7C3AED',
    },
  ];

  const activeIndex = Math.max(
    0,
    tabs.findIndex((t) => t.key === activeTab)
  );
  const slotWidth = trackWidth > 0 ? (trackWidth - 5 * (tabs.length - 1)) / tabs.length : 0;

  const [slideX] = useState(() => new Animated.Value(0));
  const [stretchX] = useState(() => new Animated.Value(1));
  const hasMeasuredRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReducedMotion(enabled);
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    let mq: MediaQueryList | undefined;
    const onMq = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (mq.matches) void Promise.resolve().then(() => { if (mounted) setReducedMotion(true); });
      mq.addEventListener?.('change', onMq);
    }
    return () => {
      mounted = false;
      sub.remove();
      mq?.removeEventListener?.('change', onMq);
    };
  }, []);

  useEffect(() => {
    if (slotWidth <= 0) return;
    const targetX = activeIndex * (slotWidth + 5);
    if (!hasMeasuredRef.current || reducedMotion) {
      hasMeasuredRef.current = true;
      slideX.setValue(targetX);
      stretchX.setValue(1);
      return;
    }

    Animated.parallel([
      Animated.timing(slideX, {
        toValue: targetX,
        duration: TIMINGS.slide,
        easing: GINGER_EASING,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.sequence([
        Animated.timing(stretchX, {
          toValue: 1.09,
          duration: Math.round(TIMINGS.press * 0.8),
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(stretchX, {
          toValue: 1,
          duration: Math.round(TIMINGS.gleam * 0.65),
          easing: GINGER_EASING,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    ]).start();
  }, [activeIndex, slotWidth, reducedMotion, slideX, stretchX]);

  const handleTrackLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - trackWidth) > 0.5) {
      setTrackWidth(w);
    }
  };

  const handleKeyDown = (e: unknown, idx: number) => {
    if (Platform.OS !== 'web') return;
    const key = (e as { nativeEvent?: { key?: string } })?.nativeEvent?.key;
    if (key === 'ArrowRight') {
      onSelectTab(tabs[(idx + 1) % tabs.length].key);
    } else if (key === 'ArrowLeft') {
      onSelectTab(tabs[(idx - 1 + tabs.length) % tabs.length].key);
    }
  };

  // Đồng bộ bảng màu Vivu AI (Ocean Blue / Sky Frost / Slate Dark)
  const outerTrayBg = isDark ? '#0B1628' : '#E6F0FF';
  const outerTrayBorder = isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(37, 99, 235, 0.16)';
  const icingPillBg = isDark ? theme.primary : '#FFFFFF';
  const icingPillBorder = isDark ? '#60A5FA' : 'rgba(37, 99, 235, 0.22)';
  const activeTabItem = tabs[activeIndex];

  const pillShadowStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({
          boxShadow: isDark
            ? '0 6px 18px rgba(37, 99, 235, 0.35), inset 0 1.5px 0 rgba(255,255,255,0.28)'
            : '0 6px 16px rgba(15, 23, 42, 0.10), inset 0 2px 0 #FFFFFF',
        } as unknown as ViewStyle)
      : {
          elevation: 4,
          shadowColor: isDark ? theme.primary : '#0F172A',
          shadowOpacity: isDark ? 0.3 : 0.1,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 3 },
        };

  return (
    <View
      style={[
        styles.outerTray,
        {
          backgroundColor: outerTrayBg,
          borderColor: outerTrayBorder,
        },
      ]}
    >
      <View
        accessibilityRole="tablist"
        accessibilityLabel="Điều hướng quản trị viên"
        style={styles.innerTrack}
        onLayout={handleTrackLayout}
      >
        {/* Sliding Icing Pill */}
        {slotWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.icingPill,
              pillShadowStyle,
              {
                width: slotWidth,
                backgroundColor: icingPillBg,
                borderColor: icingPillBorder,
                transform: [{ translateX: slideX }, { scaleX: stretchX }],
              },
            ]}
          >
            {/* Top icing rim highlight */}
            <View
              style={[
                styles.icingRim,
                {
                  backgroundColor: isDark
                    ? 'rgba(255,255,255,0.2)'
                    : `${activeTabItem.accentColor}14`,
                },
              ]}
            />
          </Animated.View>
        )}

        {tabs.map((tab, idx) => {
          const isActive = tab.key === activeTab;
          const isFocused = focusedKey === tab.key;
          const activeTextColor = isDark ? '#FFFFFF' : tab.accentColor;
          const idleTextColor = isDark ? '#94A3B8' : '#475569';

          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={tab.label}
              onPress={() => onSelectTab(tab.key)}
              onFocus={() => setFocusedKey(tab.key)}
              onBlur={() => setFocusedKey(null)}
              onKeyDown={(e: unknown) => handleKeyDown(e, idx)}
              style={({ pressed }) => [
                styles.tabBtn,
                isCompact && { flexDirection: 'column', paddingHorizontal: 1, paddingVertical: 6 },
                { opacity: pressed ? 0.8 : 1 },
                isFocused && styles.focusRing,
              ]}
            >
              <Ionicons
                name={tab.icon}
                size={isCompact ? 13 : 14}
                color={isActive ? activeTextColor : idleTextColor}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.tabText,
                  {
                    fontSize: isCompact ? 10 : 11,
                    color: isActive ? activeTextColor : idleTextColor,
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
  );
};

const styles = StyleSheet.create({
  outerTray: {
    borderRadius: 27,
    borderWidth: 1,
    padding: 8,
    marginTop: 2,
  },
  innerTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    gap: 5,
    position: 'relative',
  },
  icingPill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 15,
    borderWidth: 1,
    overflow: 'hidden',
  },
  icingRim: {
    height: 6,
    marginHorizontal: 8,
    marginTop: 2,
    borderRadius: 99,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 10,
    borderRadius: 15,
  },
  tabText: {
    letterSpacing: -0.2,
  },
  focusRing: {
    outlineStyle: 'solid',
    outlineWidth: 2,
    outlineColor: '#2563EB',
  } as unknown as ViewStyle,
});
