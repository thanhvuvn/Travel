import React, { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '../context/LanguageContext';
import { FadeInView } from '../components/AnimatedUI';
import { useTheme } from '../context/ThemeContext';

interface OnboardingProps {
  onFinish: () => void;
}

const SLIDES: {
  icon: keyof typeof Ionicons.glyphMap;
  photo: number;
  caption: string;
  captionEn: string;
  title: string;
  titleEn: string;
  desc: string;
  descEn: string;
}[] = [
  {
    icon: 'sparkles',
    photo: require('../../assets/intro-dn02.jpg'),
    caption: 'Cầu Rồng · Đà Nẵng',
    captionEn: 'Dragon Bridge · Da Nang',
    title: 'Lên lịch theo cách bạn thích',
    titleEn: 'Plan a trip your way',
    desc: 'Chọn số ngày, sở thích và ngân sách. Vivu AI sẽ sắp xếp các điểm đến theo giờ mở cửa và quãng đường di chuyển.',
    descEn: 'Choose your dates, interests and budget. Vivu AI groups nearby stops and plans around opening hours.',
  },
  {
    icon: 'camera',
    photo: require('../../assets/intro-dn01.jpg'),
    caption: 'Mì Quảng · Đà Nẵng',
    captionEn: 'Mi Quang · Da Nang',
    title: 'Thấy món ngon, chụp ngay',
    titleEn: 'Snap a dish you want to try',
    desc: 'Chụp ảnh món ăn để Vivu AI gợi ý tên món, tìm quán và giúp bạn thêm điểm dừng vào lịch trình.',
    descEn: 'Take a photo to identify a local dish, find a place to try it and add a stop to your trip.',
  },
  {
    icon: 'location',
    photo: require('../../assets/intro-ha04.jpg'),
    caption: 'Sông Hoài · Hội An',
    captionEn: 'Hoai River · Hoi An',
    title: 'Khám phá quanh bạn',
    titleEn: 'Explore nearby',
    desc: 'Tìm điểm đến gần bạn trên bản đồ. Chạm vào một địa điểm để xem thông tin và mở chỉ đường trong Google Maps.',
    descEn: 'Find places near you on the map. Tap a spot for details and open directions in Google Maps.',
  },
];

export const Onboarding: React.FC<OnboardingProps> = ({ onFinish }) => {
  const { theme } = useTheme();
  const { isVietnamese } = useLanguage();
  const [index, setIndex] = useState(0);
  const { height } = useWindowDimensions();
  const slide = SLIDES[index];
  const isLast = index === SLIDES.length - 1;

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <View style={styles.topRow}>
        <Text style={[styles.brand, { color: theme.primaryLight }]}>Vivu AI</Text>
        {!isLast ? (
          <TouchableOpacity accessibilityRole="button" hitSlop={10} onPress={onFinish}>
            <Text style={[styles.skip, { color: theme.textMuted }]}>{isVietnamese ? 'Bỏ qua' : 'Skip'}</Text>
          </TouchableOpacity>
        ) : (
          <View />
        )}
      </View>

      <ScrollView key={index} contentContainerStyle={styles.center} showsVerticalScrollIndicator={false}>
        <FadeInView duration={210} slideOffset={6}>
          <View style={[styles.hero, { height: Math.max(160, Math.min(440, height * 0.47)), backgroundColor: theme.blueLight }]}>
            <Image source={slide.photo} style={styles.photo} resizeMode="cover" />
            <View style={styles.caption}>
              <Ionicons name="location-sharp" size={14} color="#fff" />
              <Text style={styles.captionText}>{isVietnamese ? slide.caption : slide.captionEn}</Text>
            </View>
          </View>
          <View style={styles.step}>
            <Ionicons name={slide.icon} size={17} color={theme.primaryLight} />
            <Text style={[styles.count, { color: theme.primaryLight }]}>0{index + 1} / 0{SLIDES.length}</Text>
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>{isVietnamese ? slide.title : slide.titleEn}</Text>
          <Text style={[styles.desc, { color: theme.textMuted }]}>{isVietnamese ? slide.desc : slide.descEn}</Text>
        </FadeInView>
      </ScrollView>

      <View style={styles.bottom}>
        <View style={styles.dots}>
          {SLIDES.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                { backgroundColor: i === index ? theme.primary : theme.border },
                i === index && styles.dotActive,
              ]}
            />
          ))}
        </View>

        <TouchableOpacity
          accessibilityRole="button"
          style={[styles.nextBtn, { backgroundColor: theme.primary }]}
          onPress={() => (isLast ? onFinish() : setIndex(index + 1))}
          activeOpacity={0.85}
        >
          <Text style={styles.nextText}>
            {isLast ? (isVietnamese ? 'Bắt đầu khám phá' : 'Start Exploring') : isVietnamese ? 'Tiếp tục' : 'Next'}
          </Text>
          <Ionicons name={isLast ? 'checkmark' : 'arrow-forward'} size={18} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingVertical: 16 },
  topRow: { height: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { fontSize: 20, fontWeight: '900' },
  skip: { fontSize: 14, fontWeight: '600' },
  center: { flexGrow: 1, justifyContent: 'center', paddingVertical: 10 },
  photo: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  hero: { borderRadius: 26, overflow: 'hidden', justifyContent: 'flex-end', padding: 16 },
  caption: { alignSelf: 'flex-start', backgroundColor: 'rgba(8,18,37,0.78)', flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 16, paddingVertical: 7, paddingHorizontal: 12 },
  captionText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  step: { flexDirection: 'row', gap: 7, alignItems: 'center', marginTop: 22, marginBottom: 8 },
  count: { fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  title: { fontSize: 25, fontWeight: '800', marginBottom: 10 },
  desc: { fontSize: 15, lineHeight: 23 },
  bottom: { gap: 16, paddingTop: 10 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotActive: { width: 24 },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 16,
    gap: 8,
  },
  nextText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
