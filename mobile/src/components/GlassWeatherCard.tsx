import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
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
import { WeatherInfo } from '../types';

export interface GlassWeatherCardProps {
  weather: WeatherInfo;
  locationLabel: string;
  isLive: boolean;
  onRefresh: () => void;
}

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const TOGGLE_DURATION_MS = 300;

export const GlassWeatherCard: React.FC<GlassWeatherCardProps> = ({
  weather,
  locationLabel,
  isLive,
  onRefresh,
}) => {
  const { isDark } = useTheme();
  const { isVietnamese, t } = useLanguage();
  const { width: windowWidth } = useWindowDimensions();

  const [unit, setUnit] = useState<'C' | 'F'>('C');
  const [reducedMotion, setReducedMotion] = useState(() => Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [focusedId, setFocusedId] = useState<string | null>(null);

  const [unitAnim] = React.useState(() => new Animated.Value(1));

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted && Platform.OS !== 'web') setReducedMotion(enabled);
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    let mq: MediaQueryList | undefined;
    const onMq = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      mq.addEventListener?.('change', onMq);
    }
    return () => {
      mounted = false;
      sub.remove();
      mq?.removeEventListener?.('change', onMq);
    };
  }, []);

  const toggleUnit = () => {
    const next = unit === 'C' ? 'F' : 'C';
    if (reducedMotion) {
      setUnit(next);
      return;
    }
    unitAnim.setValue(0.65);
    setUnit(next);
    Animated.timing(unitAnim, {
      toValue: 1,
      duration: TOGGLE_DURATION_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  const displayTemp =
    unit === 'C' ? Math.round(weather.temp) : Math.round((weather.temp * 9) / 5 + 32);

  const conditionText = isVietnamese
    ? weather.label
    : weather.labelEn || weather.label;
  const tipText = isVietnamese
    ? weather.recommendation
    : weather.recommendationEn || weather.recommendation;

  const isRainy = weather.condition === 'rainy';
  const isCompact = windowWidth <= 380;

  // Frosted Glass palette (#ffffff36, #ffffff0d, #ffffff69, #45193630, #30163255)
  const backdropBase = isRainy
    ? isDark
      ? '#1E293B'
      : '#2B4C7E'
    : isDark
    ? '#301632'
    : '#3B2654';

  const webGlassStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(22px) saturate(165%)',
          WebkitBackdropFilter: 'blur(22px) saturate(165%)',
          backgroundImage: isRainy
            ? 'linear-gradient(135deg, #ffffff36 0%, #ffffff0d 55%, #45193630 100%)'
            : 'linear-gradient(135deg, #ffffff36 0%, #ffffff0d 55%, #30163255 100%)',
          boxShadow:
            '0 14px 32px rgba(15, 23, 42, 0.22), inset 0 1px 0 #ffffff69, inset 0 -1px 0 #ffffff0d',
        } as unknown as ViewStyle)
      : {
          elevation: 8,
          shadowColor: '#1E1B4B',
          shadowOpacity: 0.24,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
        };

  return (
    <View style={[styles.ambientShell, { backgroundColor: backdropBase }]}>
      {/* Subtle atmospheric glow orbs */}
      <View
        pointerEvents="none"
        style={[
          styles.glowOrbTop,
          { backgroundColor: isRainy ? '#60A5FA44' : '#F59E0B44' },
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.glowOrbBottom,
          { backgroundColor: '#45193630' },
        ]}
      />

      {/* Frosted Glass Card */}
      <View style={[styles.frostedCard, webGlassStyle]}>
        <View style={styles.topRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              isVietnamese
                ? `Thời tiết tại ${locationLabel}: ${displayTemp} độ ${unit}, ${conditionText}. Chạm để đổi sang độ ${unit === 'C' ? 'F' : 'C'}.`
                : `Weather in ${locationLabel}: ${displayTemp} degrees ${unit}, ${conditionText}. Tap to switch to ${unit === 'C' ? 'Fahrenheit' : 'Celsius'}.`
            }
            accessibilityHint={
              isVietnamese
                ? 'Nhấn để chuyển đổi giữa độ C và độ F'
                : 'Tap to toggle Celsius and Fahrenheit'
            }
            onPress={toggleUnit}
            onFocus={() => setFocusedId('gw-temp')}
            onBlur={() => setFocusedId(null)}
            style={({ pressed }) => [
              styles.tempTouchArea,
              { minWidth: isCompact ? 185 : 215 },
              pressed && { opacity: 0.85 },
              focusedId === 'gw-temp' && styles.focusRing,
            ]}
          >
            <View style={styles.tempHeaderRow}>
              <Text style={styles.emoji}>
                {weather.condition === 'sunny'
                  ? '☀️'
                  : weather.condition === 'rainy'
                  ? '🌧️'
                  : '⛅'}
              </Text>
              <Animated.View style={{ opacity: unitAnim, flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                <Text style={[styles.tempValue, isCompact && { fontSize: 30 }]}>
                  {displayTemp}°{unit}
                </Text>
                <View style={styles.unitPill}>
                  <Text style={styles.unitPillText}>
                    {unit === 'C' ? '°C → °F' : '°F → °C'}
                  </Text>
                </View>
              </Animated.View>
            </View>

            <Text style={styles.conditionLabel} numberOfLines={1}>
              {conditionText}
            </Text>

            <Text style={styles.metaText} numberOfLines={2}>
              {locationLabel} • {isVietnamese ? 'Độ ẩm' : 'Humidity'} {weather.humidity}% •{' '}
              {isVietnamese ? 'Mưa' : 'Rain'} {weather.rain_chance}%
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              isVietnamese ? 'Cập nhật thời tiết thực tế' : 'Refresh live weather'
            }
            onPress={onRefresh}
            onFocus={() => setFocusedId('gw-refresh')}
            onBlur={() => setFocusedId(null)}
            style={({ pressed }) => [
              styles.liveBadge,
              {
                backgroundColor: isLive ? 'rgba(16, 185, 129, 0.25)' : '#ffffff24',
                borderColor: isLive ? 'rgba(110, 231, 183, 0.65)' : '#ffffff69',
              },
              pressed && { opacity: 0.8 },
              focusedId === 'gw-refresh' && styles.focusRing,
            ]}
          >
            <Ionicons
              name="refresh"
              size={12}
              color={isLive ? '#A7F3D0' : '#FFFFFF'}
            />
            <Text style={[styles.liveBadgeText, isLive && { color: '#A7F3D0' }]}>
              {isLive ? 'LIVE' : isVietnamese ? 'Cập nhật' : 'Refresh'}
            </Text>
          </Pressable>
        </View>

        {/* Smart Weather Travel Tip */}
        <View style={styles.tipBox}>
          <Ionicons
            name={isRainy ? 'umbrella-outline' : 'sunny-outline'}
            size={14}
            color="#FDE68A"
            style={{ marginTop: 1 }}
          />
          <Text style={styles.tipText}>
            <Text style={{ fontWeight: '800', color: '#FFFFFF' }}>
              {t('home_weather_tip')}
            </Text>
            {tipText}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  ambientShell: {
    marginHorizontal: 14,
    marginTop: 12,
    borderRadius: 26,
    overflow: 'hidden',
    position: 'relative',
  },
  glowOrbTop: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    top: -45,
    right: -25,
  },
  glowOrbBottom: {
    position: 'absolute',
    width: 180,
    height: 120,
    borderRadius: 90,
    bottom: -45,
    left: -25,
  },
  frostedCard: {
    backgroundColor: '#ffffff36',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#ffffff69',
    padding: 22,
    gap: 5,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  tempTouchArea: {
    flex: 1,
    gap: 5,
    borderRadius: 14,
    padding: 2,
  },
  tempHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  emoji: {
    fontSize: 28,
  },
  tempValue: {
    fontSize: 34,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.8,
  },
  unitPill: {
    marginTop: 4,
    backgroundColor: '#ffffff24',
    borderWidth: 1,
    borderColor: '#ffffff69',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 99,
  },
  unitPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  conditionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  metaText: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.84)',
    lineHeight: 16,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  liveBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  tipBox: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: '#ffffff0d',
    borderWidth: 1,
    borderColor: '#ffffff36',
    borderRadius: 14,
    padding: 10,
  },
  tipText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 17,
    color: 'rgba(255, 255, 255, 0.92)',
  },
  focusRing: {
    outlineStyle: 'solid',
    outlineWidth: 2,
    outlineColor: '#FFFFFF',
  } as unknown as ViewStyle,
});
