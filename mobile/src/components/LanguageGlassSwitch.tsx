// From Uiverse.io by Galahhad - https://uiverse.io/Galahhad/strong-squid-82
// MIT License, Copyright (c) https://youtu.be/S6T6hrc8cQo, Galahhad (Galahad)

import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

export interface LanguageGlassSwitchProps {
  language: 'vi' | 'en';
  onChangeLanguage: (lang: 'vi' | 'en') => void;
  accessibilityLabel?: string;
}

const CONTAINER_W = 74;
const CONTAINER_H = 33;
const ORB_SIZE = 26;
const TRAVEL_X = CONTAINER_W - ORB_SIZE - 7;
const LIQUID_EASING = Easing.bezier(0.68, -0.55, 0.265, 1.55);
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const UkFlagCircle: React.FC = () => (
  <View style={styles.flagBaseUk}>
    {/* Diagonal St Andrew & St Patrick saltires */}
    <View style={[styles.ukDiagWhite, { transform: [{ rotate: '35deg' }] }]} />
    <View style={[styles.ukDiagWhite, { transform: [{ rotate: '-35deg' }] }]} />
    <View style={[styles.ukDiagRed, { transform: [{ rotate: '35deg' }] }]} />
    <View style={[styles.ukDiagRed, { transform: [{ rotate: '-35deg' }] }]} />
    {/* White St George cross */}
    <View style={styles.ukCrossHWhite} />
    <View style={styles.ukCrossVWhite} />
    {/* Red St George cross */}
    <View style={styles.ukCrossHRed} />
    <View style={styles.ukCrossVRed} />
  </View>
);

const VietnamFlagCircle: React.FC = () => (
  <View style={styles.flagBaseVn}>
    <Ionicons name="star" size={13} color="#FFCD00" />
  </View>
);

export const LanguageGlassSwitch: React.FC<LanguageGlassSwitchProps> = ({
  language,
  onChangeLanguage,
  accessibilityLabel = 'Switch language between English and Vietnamese',
}) => {
  const { isDark } = useTheme();
  const isVi = language === 'vi';

  const [reducedMotion, setReducedMotion] = useState(() => Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);

  const [colorAnim] = React.useState(() => new Animated.Value(isVi ? 1 : 0));
  const [orbAnim] = React.useState(() => new Animated.Value(isVi ? 1 : 0));
  const [bounceAnim] = React.useState(() => new Animated.Value(1));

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

  useEffect(() => {
    const target = isVi ? 1 : 0;
    if (reducedMotion) {
      colorAnim.setValue(target);
      orbAnim.setValue(target);
      bounceAnim.setValue(1);
      return;
    }

    Animated.parallel([
      Animated.timing(colorAnim, {
        toValue: target,
        duration: 400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(orbAnim, {
        toValue: target,
        duration: 400,
        easing: LIQUID_EASING,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.sequence([
        Animated.timing(bounceAnim, {
          toValue: 1.07,
          duration: 180,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(bounceAnim, {
          toValue: 1,
          duration: 220,
          easing: LIQUID_EASING,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    ]).start();
  }, [isVi, reducedMotion, colorAnim, orbAnim, bounceAnim]);

  // EN: soft blue Liquid Glass -> VI: elegant crimson red Liquid Glass
  const pillBg = colorAnim.interpolate({
    inputRange: [0, 1],
    outputRange: isDark ? ['#1E40AF', '#9F1239'] : ['#2563EB', '#C81E2B'],
  });

  const orbTranslateX = orbAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [3.5, TRAVEL_X],
  });

  const orbRotate = orbAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['0deg', '16deg', '0deg'],
  });

  const enOpacity = orbAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.25, 0],
  });

  const viOpacity = orbAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 0.25, 1],
  });

  const glassStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(16px) saturate(180%)',
          WebkitBackdropFilter: 'blur(16px) saturate(180%)',
          cursor: 'pointer',
          boxShadow: isDark
            ? '0 8px 20px rgba(0, 0, 0, 0.42), inset 0 1px 1px rgba(255, 255, 255, 0.35)'
            : '0 8px 20px rgba(15, 23, 42, 0.16), inset 0 1.5px 1px rgba(255, 255, 255, 0.45)',
        } as unknown as ViewStyle)
      : {
          elevation: 5,
          shadowColor: '#0F172A',
          shadowOpacity: 0.22,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 4 },
        };

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: isVi }}
      accessibilityLabel={accessibilityLabel}
      onPress={() => onChangeLanguage(isVi ? 'en' : 'vi')}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.wrapper,
        { transform: [{ scale: pressed ? 0.94 : hovered ? 1.03 : 1 }] },
        focused && styles.focusRing,
      ]}
    >
      <Animated.View style={[styles.container, glassStyle, { backgroundColor: pillBg }]}>
        {/* Liquid Glass specular top reflection */}
        <View pointerEvents="none" style={styles.specularTop} />
        <View pointerEvents="none" style={styles.innerBorder} />

        {/* Subtle decorative emblem accents */}
        <Animated.View
          pointerEvents="none"
          style={[styles.decorStarLeft, { opacity: viOpacity }]}
        >
          <Ionicons name="star" size={7} color="rgba(255, 205, 0, 0.35)" />
        </Animated.View>
        <Animated.View
          pointerEvents="none"
          style={[styles.decorStarRight, { opacity: enOpacity }]}
        >
          <Ionicons name="sparkles" size={8} color="rgba(255, 255, 255, 0.32)" />
        </Animated.View>

        {/* Crossfading VI (left) & EN (right) labels */}
        <Animated.View pointerEvents="none" style={[styles.labelLeft, { opacity: viOpacity }]}>
          <Text style={styles.langText}>VI</Text>
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.labelRight, { opacity: enOpacity }]}>
          <Text style={styles.langText}>EN</Text>
        </Animated.View>

        {/* Floating 3D Flag Thumb */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumbOrb,
            {
              transform: [
                { translateX: orbTranslateX },
                { rotate: orbRotate },
                { scale: bounceAnim },
              ],
            },
          ]}
        >
          <Animated.View style={[styles.flagLayer, { opacity: enOpacity }]}>
            <UkFlagCircle />
          </Animated.View>
          <Animated.View style={[styles.flagLayer, { opacity: viOpacity }]}>
            <VietnamFlagCircle />
          </Animated.View>
          {/* Glossy glass lens sheen over flag */}
          <View style={styles.thumbGloss} />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: 99,
  },
  container: {
    width: CONTAINER_W,
    height: CONTAINER_H,
    borderRadius: 99,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
  },
  specularTop: {
    position: 'absolute',
    top: 2,
    left: 8,
    right: 8,
    height: 9,
    borderRadius: 99,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  innerBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.34)',
  },
  decorStarLeft: {
    position: 'absolute',
    top: 7,
    left: 9,
  },
  decorStarRight: {
    position: 'absolute',
    top: 7,
    right: 9,
  },
  labelLeft: {
    position: 'absolute',
    left: 11,
    justifyContent: 'center',
  },
  labelRight: {
    position: 'absolute',
    right: 11,
    justifyContent: 'center',
  },
  langText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  thumbOrb: {
    position: 'absolute',
    left: 0,
    width: ORB_SIZE,
    height: ORB_SIZE,
    borderRadius: ORB_SIZE / 2,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.9)',
    overflow: 'hidden',
    ...Platform.select({
      web: {
        boxShadow: '0 3px 10px rgba(0, 0, 0, 0.28)',
      } as unknown as ViewStyle,
      default: {
        elevation: 6,
        shadowColor: '#000',
        shadowOpacity: 0.28,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },
  flagLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  thumbGloss: {
    position: 'absolute',
    top: 1,
    left: 4,
    right: 4,
    height: 11,
    borderRadius: 99,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  flagBaseUk: {
    flex: 1,
    backgroundColor: '#012169',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  ukDiagWhite: {
    position: 'absolute',
    width: 36,
    height: 4,
    backgroundColor: '#FFFFFF',
  },
  ukDiagRed: {
    position: 'absolute',
    width: 36,
    height: 1.8,
    backgroundColor: '#C8102E',
  },
  ukCrossHWhite: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 6.5,
    backgroundColor: '#FFFFFF',
  },
  ukCrossVWhite: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 6.5,
    backgroundColor: '#FFFFFF',
  },
  ukCrossHRed: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 3.5,
    backgroundColor: '#C8102E',
  },
  ukCrossVRed: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 3.5,
    backgroundColor: '#C8102E',
  },
  flagBaseVn: {
    flex: 1,
    backgroundColor: '#DA251D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusRing: {
    outlineStyle: 'solid',
    outlineWidth: 2,
    outlineColor: '#60A5FA',
  } as unknown as ViewStyle,
});
