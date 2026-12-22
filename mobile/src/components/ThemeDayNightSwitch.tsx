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
  View,
  ViewStyle,
} from 'react-native';

export interface ThemeDayNightSwitchProps {
  value: boolean;
  onValueChange: (nextValue: boolean) => void;
  accessibilityLabel?: string;
}

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const SKY_EASING = Easing.bezier(0, -0.02, 0.4, 1.25);
const CIRCLE_EASING = Easing.bezier(0, -0.02, 0.35, 1.17);

const CONTAINER_W = 74;
const CONTAINER_H = 33;
const ORB_SIZE = 26;
const TRAVEL_X = CONTAINER_W - ORB_SIZE - 7;

export const ThemeDayNightSwitch: React.FC<ThemeDayNightSwitchProps> = ({
  value,
  onValueChange,
  accessibilityLabel = 'Chế độ tối (Dark Mode)',
}) => {
  const [reducedMotion, setReducedMotion] = useState(() => Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [focused, setFocused] = useState(false);

  const [progress] = React.useState(() => new Animated.Value(value ? 1 : 0));
  const [orbProgress] = React.useState(() => new Animated.Value(value ? 1 : 0));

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
    const target = value ? 1 : 0;
    if (reducedMotion) {
      progress.setValue(target);
      orbProgress.setValue(target);
      return;
    }

    Animated.parallel([
      Animated.timing(progress, {
        toValue: target,
        duration: 500,
        easing: SKY_EASING,
        useNativeDriver: false,
      }),
      Animated.timing(orbProgress, {
        toValue: target,
        duration: 300,
        easing: CIRCLE_EASING,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  }, [value, reducedMotion, progress, orbProgress]);

  // Day sky (#2B6CB0 / #3D7EAE synced with Vivu Blue) -> Night sky (#0F172A / #1D1F2C)
  const skyBg = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['#2E75B6', '#111827'],
  });

  const orbTranslateX = orbProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [3.5, TRAVEL_X],
  });

  const moonSlideX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [ORB_SIZE, 0],
  });

  const cloudsTranslateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 32],
  });

  const starsTranslateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-28, 0],
  });

  const starsOpacity = progress.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0, 0.4, 1],
  });

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={accessibilityLabel}
      onPress={() => onValueChange(!value)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.wrapper,
        pressed && { transform: [{ scale: 0.96 }] },
        focused && styles.focusRing,
      ]}
    >
      <Animated.View style={[styles.container, { backgroundColor: skyBg }]}>
        {/* Inner shadow rim */}
        <View pointerEvents="none" style={styles.innerShadow} />

        {/* Day Clouds */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.cloudsWrap,
            { transform: [{ translateY: cloudsTranslateY }] },
          ]}
        >
          {/* Back clouds (#AACADF) */}
          <View style={[styles.cloud, styles.backCloud1]} />
          <View style={[styles.cloud, styles.backCloud2]} />
          <View style={[styles.cloud, styles.backCloud3]} />
          {/* Front clouds (#F3FDFF) */}
          <View style={[styles.cloud, styles.frontCloud1]} />
          <View style={[styles.cloud, styles.frontCloud2]} />
          <View style={[styles.cloud, styles.frontCloud3]} />
          <View style={[styles.cloud, styles.frontCloud4]} />
        </Animated.View>

        {/* Night Stars */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.starsWrap,
            {
              opacity: starsOpacity,
              transform: [{ translateY: starsTranslateY }],
            },
          ]}
        >
          <View style={[styles.star, { top: 6, left: 8, width: 3.5, height: 3.5 }]} />
          <View style={[styles.star, { top: 15, left: 16, width: 2.5, height: 2.5 }]} />
          <View style={[styles.star, { top: 8, left: 26, width: 4, height: 4 }]} />
          <View style={[styles.star, { top: 22, left: 10, width: 2.5, height: 2.5 }]} />
          <View style={[styles.star, { top: 21, left: 23, width: 3, height: 3 }]} />
          <View style={[styles.star, { top: 12, left: 36, width: 2.5, height: 2.5 }]} />
        </Animated.View>

        {/* Concentric Halo + Sun / Moon Orb */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.orbTrack,
            { transform: [{ translateX: orbTranslateX }] },
          ]}
        >
          <View style={styles.haloOuter} />
          <View style={styles.haloInner} />
          <View style={styles.sunOrb}>
            <Animated.View
              style={[
                styles.moonOrb,
                { transform: [{ translateX: moonSlideX }] },
              ]}
            >
              <View style={[styles.crater, { top: 8, left: 4, width: 8, height: 8 }]} />
              <View style={[styles.crater, { top: 12, left: 15, width: 5, height: 5 }]} />
              <View style={[styles.crater, { top: 4, left: 11, width: 3.5, height: 3.5 }]} />
            </Animated.View>
          </View>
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
    ...Platform.select({
      web: {
        cursor: 'pointer',
        boxShadow: '0 -1px 2px rgba(0,0,0,0.22), 0 1px 2px rgba(255,255,255,0.85)',
      } as unknown as ViewStyle,
      default: {
        elevation: 3,
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 3,
        shadowOffset: { width: 0, height: 1 },
      },
    }),
  },
  innerShadow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.16)',
    zIndex: 5,
  },
  cloudsWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 22,
  },
  cloud: {
    position: 'absolute',
    borderRadius: 99,
  },
  backCloud1: {
    width: 18,
    height: 18,
    bottom: -6,
    left: 22,
    backgroundColor: '#AACADF',
  },
  backCloud2: {
    width: 22,
    height: 22,
    bottom: -5,
    left: 38,
    backgroundColor: '#AACADF',
  },
  backCloud3: {
    width: 18,
    height: 18,
    bottom: -3,
    right: -4,
    backgroundColor: '#AACADF',
  },
  frontCloud1: {
    width: 16,
    height: 16,
    bottom: -8,
    left: 4,
    backgroundColor: '#F3FDFF',
  },
  frontCloud2: {
    width: 18,
    height: 18,
    bottom: -9,
    left: 18,
    backgroundColor: '#F3FDFF',
  },
  frontCloud3: {
    width: 20,
    height: 20,
    bottom: -8,
    left: 34,
    backgroundColor: '#F3FDFF',
  },
  frontCloud4: {
    width: 22,
    height: 22,
    bottom: -6,
    right: -6,
    backgroundColor: '#F3FDFF',
  },
  starsWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 44,
    height: CONTAINER_H,
  },
  star: {
    position: 'absolute',
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
  orbTrack: {
    position: 'absolute',
    top: (CONTAINER_H - ORB_SIZE) / 2,
    left: 0,
    width: ORB_SIZE,
    height: ORB_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  haloOuter: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  haloInner: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  sunOrb: {
    width: ORB_SIZE,
    height: ORB_SIZE,
    borderRadius: ORB_SIZE / 2,
    backgroundColor: '#ECCA2F',
    overflow: 'hidden',
    borderWidth: 0.8,
    borderColor: 'rgba(254, 255, 239, 0.65)',
  },
  moonOrb: {
    width: '100%',
    height: '100%',
    borderRadius: ORB_SIZE / 2,
    backgroundColor: '#C4C9D1',
    position: 'relative',
  },
  crater: {
    position: 'absolute',
    borderRadius: 99,
    backgroundColor: '#959DB1',
  },
  focusRing: {
    outlineStyle: 'solid',
    outlineWidth: 2,
    outlineColor: '#2563EB',
  } as unknown as ViewStyle,
});
