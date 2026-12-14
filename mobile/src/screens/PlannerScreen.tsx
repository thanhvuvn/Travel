import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GUEST_AI_LIMIT, useAppData } from '../context/AppDataContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { FadeInView, PulseView, ScalePress } from '../components/AnimatedUI';
import { Area, WeatherCondition } from '../types';
import { formatCurrency } from '../utils/format';
import { MOCK_TRAVEL_EVENTS } from '../data/mockEvents';

interface PlannerScreenProps {
  onPlanGenerated: () => void;
}

export const PlannerScreen: React.FC<PlannerScreenProps> = ({ onPlanGenerated }) => {
  const { theme } = useTheme();
  const { isVietnamese, t } = useLanguage();
  const { role, openAuthModal } = useAuth();
  const { createPlan, guestUsed, weatherCondition } = useAppData();
  const [errorKind, setErrorKind] = useState<null | 'error' | 'limit' | 'empty'>(null);
  const [area, setArea] = useState<Area | 'both'>('both');
  const [days, setDays] = useState<number>(2);
  const [people, setPeople] = useState<number>(2);
  const [interests, setInterests] = useState<string[]>([
    'food',
    'checkin',
    'culture',
  ]);
  const [budget, setBudget] = useState<number>(3000000);
  const [selectedEvent, setSelectedEvent] = useState<string>('none');
  const [selectedWeather, setSelectedWeather] = useState<WeatherCondition>(weatherCondition);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingTextIndex, setLoadingTextIndex] = useState<number>(0);

  const interestOptions = [
    { key: 'food', label: isVietnamese ? 'Ẩm thực đặc sản' : 'Local Cuisine', icon: '🍜' },
    { key: 'checkin', label: isVietnamese ? 'Sống ảo / Check-in' : 'Photo Spots', icon: '📸' },
    { key: 'beach', label: isVietnamese ? 'Tắm biển & Thư giãn' : 'Beach & Relax', icon: '🏖️' },
    { key: 'culture', label: isVietnamese ? 'Di tích & Lịch sử' : 'Culture & Heritage', icon: '🏮' },
    { key: 'cafe', label: isVietnamese ? 'Cà phê view đẹp' : 'Scenic Cafes', icon: '☕' },
  ];

  const budgetPresets = [1500000, 3000000, 5000000, 8000000];

  const loadingQuotes = isVietnamese
    ? [
        'Vivu AI đang kết nối danh sách địa điểm thật...',
        'Đang gom cụm địa điểm gần nhau để tiết kiệm thời gian di chuyển...',
        'Đang cân đối chi phí theo ngân sách của bạn...',
        'Hoàn tất! Đang vẽ lộ trình lên bản đồ...',
      ]
    : [
        'Connecting to verified local places...',
        'Clustering nearby spots to minimize travel time...',
        'Balancing activities with your estimated budget...',
        'Almost done! Plotting your route on the map...',
      ];

  const toggleInterest = (key: string) => {
    if (interests.includes(key)) {
      if (interests.length > 1) {
        setInterests(interests.filter((i) => i !== key));
      }
    } else {
      setInterests([...interests, key]);
    }
  };

  const handleGenerate = async () => {
    setErrorKind(null);

    // Khách vãng lai hết lượt dùng thử -> chặn ngay, không cần gọi AI
    if (role === 'guest' && guestUsed >= GUEST_AI_LIMIT) {
      setErrorKind('limit');
      return;
    }

    setIsLoading(true);
    setLoadingTextIndex(0);

    const interval = setInterval(() => {
      setLoadingTextIndex((prev) => (prev < loadingQuotes.length - 1 ? prev + 1 : prev));
    }, 600);

    try {
      const result = await createPlan({
        area,
        days,
        people,
        interests,
        budget,
        event: selectedEvent,
        weatherPreference: selectedWeather,
      });
      if (result === 'ok') {
        onPlanGenerated();
      } else {
        setErrorKind(result);
      }
    } finally {
      clearInterval(interval);
      setIsLoading(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <View
        style={[
          styles.header,
          { backgroundColor: theme.surface, borderBottomColor: theme.border },
        ]}
      >
        <View style={styles.headerTitleWrap}>
          <View style={[styles.sparkleIconWrap, { backgroundColor: theme.blueLight }]}>
            <Ionicons name="sparkles" size={16} color={theme.primaryLight} />
          </View>
          <View>
            <Text style={[styles.headerTitle, { color: theme.text }]}>
              {t('planner_title')}
            </Text>
            <Text style={[styles.headerSub, { color: theme.textMuted }]}>
              {t('planner_sub')}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* BANNER GỢI Ý KHUNG GIỜ VÀNG */}
        <View
          style={[
            styles.timingBanner,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <Ionicons name="time-outline" size={15} color={theme.secondary} />
            <Text style={[styles.timingBannerTitle, { color: theme.text }]}>
              {t('planner_timing_title')}
            </Text>
          </View>
          <Text style={[styles.timingBannerDesc, { color: theme.textMuted }]}>
            {isVietnamese
              ? 'AI sẽ tự động căn giờ: Phố cổ Hội An (sau 16:30 ngắm đèn lồng), Cầu Rồng (21:00 cuối tuần), Biển Mỹ Khê (sáng sớm hoặc chiều mát).'
              : 'AI auto-schedules golden hours: Hoi An Old Town (after 16:30 for lanterns), Dragon Bridge (21:00 weekends), My Khe Beach (early morning / late afternoon).'}
          </Text>
        </View>

        {/* STEP 1 */}
        <View
          style={[
            styles.stepSection,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.stepTitle, { color: theme.text }]}>
            {t('planner_step1')}
          </Text>
          <View style={styles.areaGrid}>
            {[
              {
                key: 'danang' as const,
                emoji: '🌊',
                title: isVietnamese ? 'Đà Nẵng' : 'Da Nang',
                sub: isVietnamese ? 'Biển, cầu, ẩm thực' : 'Beaches, bridges, food',
              },
              {
                key: 'hoian' as const,
                emoji: '🏮',
                title: isVietnamese ? 'Hội An' : 'Hoi An',
                sub: isVietnamese ? 'Phố cổ, di sản' : 'Old Town, heritage',
              },
              {
                key: 'both' as const,
                emoji: '✨',
                title: isVietnamese ? 'Cả Hai Nơi' : 'Both Cities',
                sub: isVietnamese ? 'Kết hợp tối ưu' : 'Best combo trip',
              },
            ].map((opt) => {
              const isSelected = area === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[
                    styles.areaOption,
                    { backgroundColor: theme.bg, borderColor: theme.border },
                    isSelected && {
                      borderColor: theme.primaryLight,
                      backgroundColor: theme.blueLight,
                    },
                  ]}
                  onPress={() => setArea(opt.key)}
                >
                  <Text style={styles.areaEmoji}>{opt.emoji}</Text>
                  <Text
                    style={[
                      styles.areaOptionText,
                      { color: isSelected ? theme.primaryLight : theme.textMuted },
                    ]}
                  >
                    {opt.title}
                  </Text>
                  <Text style={[styles.areaOptionSub, { color: theme.textSub }]}>
                    {opt.sub}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* STEP 2 */}
        <View
          style={[
            styles.stepSection,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.stepTitle, { color: theme.text }]}>
            {t('planner_step2')}
          </Text>
          <View style={styles.rowTwoCols}>
            <View style={styles.colHalf}>
              <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
                {t('planner_days')}
              </Text>
              <View style={styles.counterWrap}>
                {[1, 2, 3, 4].map((d) => {
                  const isActive = days === d;
                  return (
                    <TouchableOpacity
                      key={d}
                      style={[
                        styles.counterBtn,
                        { backgroundColor: theme.bg, borderColor: theme.border },
                        isActive && {
                          backgroundColor: theme.primary,
                          borderColor: theme.primary,
                        },
                      ]}
                      onPress={() => setDays(d)}
                    >
                      <Text
                        style={[
                          styles.counterBtnText,
                          { color: isActive ? '#fff' : theme.textMuted },
                        ]}
                      >
                        {d}{isVietnamese ? 'N' : 'D'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.colHalf}>
              <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
                {t('planner_people')}
              </Text>
              <View style={styles.counterWrap}>
                {[1, 2, 4, 6].map((p) => {
                  const isActive = people === p;
                  return (
                    <TouchableOpacity
                      key={p}
                      style={[
                        styles.counterBtn,
                        { backgroundColor: theme.bg, borderColor: theme.border },
                        isActive && {
                          backgroundColor: theme.primary,
                          borderColor: theme.primary,
                        },
                      ]}
                      onPress={() => setPeople(p)}
                    >
                      <Text
                        style={[
                          styles.counterBtnText,
                          { color: isActive ? '#fff' : theme.textMuted },
                        ]}
                      >
                        {p === 1 ? 'Solo' : p === 2 ? (isVietnamese ? 'Đôi' : 'Pair') : isVietnamese ? `${p}ng` : `${p}p`}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        </View>

        {/* STEP 3 */}
        <View
          style={[
            styles.stepSection,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.stepHeaderRow}>
            <Text style={[styles.stepTitle, { color: theme.text, marginBottom: 0 }]}>
              {t('planner_step3')}
            </Text>
            <Text style={[styles.stepTip, { color: theme.textSub }]}>{t('planner_step3_tip')}</Text>
          </View>
          <View style={[styles.interestWrap, { marginTop: 10 }]}>
            {interestOptions.map((opt) => {
              const isSelected = interests.includes(opt.key);
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[
                    styles.interestChip,
                    { backgroundColor: theme.bg, borderColor: theme.border },
                    isSelected && {
                      backgroundColor: theme.primary,
                      borderColor: theme.primary,
                    },
                  ]}
                  onPress={() => toggleInterest(opt.key)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.interestIcon}>{opt.icon}</Text>
                  <Text
                    style={[
                      styles.interestLabel,
                      { color: isSelected ? '#fff' : theme.textMuted },
                      isSelected && { fontWeight: '700' },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* STEP 4 */}
        <View
          style={[
            styles.stepSection,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.stepHeaderRow}>
            <Text style={[styles.stepTitle, { color: theme.text, marginBottom: 0 }]}>
              {t('planner_step4')}
            </Text>
            <Text style={[styles.budgetValue, { color: theme.amber }]}>
              {formatCurrency(budget)}
            </Text>
          </View>

          <View style={[styles.budgetPresetsRow, { marginTop: 10 }]}>
            {budgetPresets.map((val) => {
              const isActive = budget === val;
              return (
                <TouchableOpacity
                  key={val}
                  style={[
                    styles.presetBtn,
                    { backgroundColor: theme.bg, borderColor: theme.border },
                    isActive && {
                      backgroundColor: theme.amberLight,
                      borderColor: theme.amber,
                    },
                  ]}
                  onPress={() => setBudget(val)}
                >
                  <Text
                    style={[
                      styles.presetBtnText,
                      { color: isActive ? theme.amber : theme.textMuted },
                      isActive && { fontWeight: '800' },
                    ]}
                  >
                    {val >= 1000000
                      ? isVietnamese
                        ? `${val / 1000000} Triệu`
                        : `${val / 1000000}M`
                      : `${val / 1000}k`}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* STEP 5: SỰ KIỆN & THỜI TIẾT ƯU TIÊN */}
        <View
          style={[
            styles.stepSection,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.stepHeaderRow}>
            <Text style={[styles.stepTitle, { color: theme.text, marginBottom: 0 }]}>
              {t('planner_step5')}
            </Text>
            <Text style={[styles.stepTip, { color: theme.textSub }]}>{t('planner_step5_tip')}</Text>
          </View>

          {/* Chọn sự kiện */}
          <Text style={[styles.fieldLabel, { color: theme.textMuted, marginTop: 10 }]}>
            {isVietnamese ? 'Sự kiện hoặc Lễ hội đặc biệt' : 'Special Event or Festival'}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 6 }}>
            {[
              { id: 'none', title: isVietnamese ? 'Tự do / Thường nhật' : 'Flexible / Everyday', icon: '✨' },
              ...MOCK_TRAVEL_EVENTS.map((e) => ({
                id: e.id,
                title: isVietnamese ? e.title : e.titleEn || e.title,
                icon: e.icon,
              })),
            ].map((ev) => {
              const active = selectedEvent === ev.id;
              return (
                <TouchableOpacity
                  key={ev.id}
                  style={[
                    styles.eventOptionChip,
                    { backgroundColor: theme.bg, borderColor: theme.border },
                    active && { backgroundColor: theme.blueLight, borderColor: theme.primaryLight },
                  ]}
                  onPress={() => setSelectedEvent(ev.id)}
                >
                  <Text style={{ fontSize: 13 }}>{ev.icon}</Text>
                  <Text
                    style={[
                      styles.eventOptionText,
                      { color: active ? theme.primaryLight : theme.textMuted },
                      active && { fontWeight: '700' },
                    ]}
                  >
                    {ev.title}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Chọn thời tiết */}
          <Text style={[styles.fieldLabel, { color: theme.textMuted, marginTop: 12 }]}>
            {isVietnamese ? 'Điều kiện thời tiết dự kiến' : 'Expected Weather Condition'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            {[
              { cond: 'sunny' as const, label: isVietnamese ? 'Nắng đẹp' : 'Sunny', icon: '☀️' },
              { cond: 'cloudy' as const, label: isVietnamese ? 'Dịu mát' : 'Mild', icon: '⛅' },
              { cond: 'rainy' as const, label: isVietnamese ? 'Mưa rào (Trú mưa)' : 'Rainy (Indoor)', icon: '🌧️' },
            ].map((w) => {
              const active = selectedWeather === w.cond;
              return (
                <TouchableOpacity
                  key={w.cond}
                  style={[
                    styles.weatherOptionBtn,
                    { backgroundColor: theme.bg, borderColor: theme.border },
                    active && { backgroundColor: theme.amberLight, borderColor: theme.amber },
                  ]}
                  onPress={() => setSelectedWeather(w.cond)}
                >
                  <Text style={{ fontSize: 13 }}>{w.icon}</Text>
                  <Text
                    style={[
                      styles.weatherOptionText,
                      { color: active ? theme.secondary : theme.textMuted },
                      active && { fontWeight: '700' },
                    ]}
                  >
                    {w.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* GENERATE BUTTON */}
        <FadeInView delay={120} style={styles.actionSection}>
          <ScalePress
            style={[styles.generateButton, { backgroundColor: theme.primary }]}
            onPress={handleGenerate}
            disabled={isLoading}
            scaleTo={0.96}
          >
            {isLoading ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator color="#fff" size="small" />
                <Text style={styles.generateButtonText}>{t('planner_loading')}</Text>
              </View>
            ) : (
              <>
                <Ionicons name="sparkles" size={18} color="#fff" />
                <Text style={styles.generateButtonText}>{t('planner_cta')}</Text>
              </>
            )}
          </ScalePress>

          {isLoading && (
            <FadeInView duration={220} slideOffset={8}>
              <View
                style={[
                  styles.quoteCard,
                  { backgroundColor: theme.blueLight, borderColor: theme.primaryLight },
                ]}
              >
                <Text style={[styles.quoteText, { color: theme.primaryLight }]}>
                  {loadingQuotes[loadingTextIndex]}
                </Text>
              </View>

              <PulseView
                style={{
                  marginTop: 10,
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: theme.surface,
                  borderWidth: 1,
                  borderColor: theme.border,
                  gap: 8,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: theme.blueLight }} />
                  <View style={{ flex: 1, gap: 5 }}>
                    <View style={{ width: '65%', height: 10, borderRadius: 5, backgroundColor: theme.border }} />
                    <View style={{ width: '40%', height: 8, borderRadius: 4, backgroundColor: theme.border }} />
                  </View>
                </View>
                <View style={{ width: '100%', height: 8, borderRadius: 4, backgroundColor: theme.border }} />
              </PulseView>
            </FadeInView>
          )}

          {role === 'guest' && (
            <Text style={[styles.disclaimerText, { color: theme.textSub, marginTop: 8 }]}>
              {isVietnamese
                ? `Khách dùng thử: còn ${Math.max(0, GUEST_AI_LIMIT - guestUsed)}/${GUEST_AI_LIMIT} lượt tạo lịch (không lưu).`
                : `Guest trial: ${Math.max(0, GUEST_AI_LIMIT - guestUsed)}/${GUEST_AI_LIMIT} generations left (unsaved).`}
            </Text>
          )}

          {errorKind && (
            <View
              style={[
                styles.errorCard,
                {
                  backgroundColor: errorKind === 'limit' ? theme.amberLight : theme.roseLight,
                  borderColor: errorKind === 'limit' ? theme.amber : theme.rose,
                },
              ]}
            >
              <Ionicons
                name={errorKind === 'limit' ? 'lock-closed' : 'cloud-offline'}
                size={28}
                color={errorKind === 'limit' ? theme.amber : theme.rose}
              />
              <Text style={[styles.errorTitle, { color: theme.text }]}>
                {errorKind === 'limit'
                  ? isVietnamese
                    ? 'Bạn đã hết lượt dùng thử'
                    : 'Trial limit reached'
                  : errorKind === 'empty'
                  ? isVietnamese
                    ? 'Không đủ địa điểm để lập lịch'
                    : 'Not enough places available'
                  : isVietnamese
                  ? 'AI đang gặp sự cố'
                  : 'AI service unavailable'}
              </Text>
              <Text style={[styles.errorDesc, { color: theme.textMuted }]}>
                {errorKind === 'limit'
                  ? isVietnamese
                    ? `Khách vãng lai chỉ được tạo ${GUEST_AI_LIMIT} lịch trình. Đăng nhập để tạo không giới hạn và lưu lịch trình.`
                    : `Guest visitors can generate up to ${GUEST_AI_LIMIT} itineraries. Sign in for unlimited plans and cloud saving.`
                  : errorKind === 'empty'
                  ? isVietnamese
                    ? 'Khu vực bạn chọn hiện chưa có địa điểm nào đang hoạt động. Hãy thử chọn khu vực khác.'
                    : 'No active places found in the selected area. Please try another area.'
                  : isVietnamese
                  ? 'Không nhận được phản hồi hợp lệ từ AI hoặc mất kết nối mạng. Vui lòng thử lại sau ít giây.'
                  : 'Could not reach the AI service or network failed. Please try again in a few seconds.'}
              </Text>
              <TouchableOpacity
                style={[
                  styles.errorBtn,
                  { backgroundColor: errorKind === 'limit' ? theme.primary : theme.rose },
                ]}
                onPress={() => (errorKind === 'limit' ? openAuthModal('login') : handleGenerate())}
              >
                <Ionicons name={errorKind === 'limit' ? 'log-in-outline' : 'refresh'} size={15} color="#fff" />
                <Text style={styles.errorBtnText}>
                  {errorKind === 'limit'
                    ? isVietnamese
                      ? 'Đăng nhập ngay'
                      : 'Sign In Now'
                    : isVietnamese
                    ? 'Thử lại'
                    : 'Retry'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <Text style={[styles.disclaimerText, { color: theme.textSub }]}>
            *AI chỉ chọn các địa điểm thật trong cơ sở dữ liệu Đà Nẵng & Hội An, đảm bảo tọa độ chính xác.
          </Text>
        </FadeInView>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  headerTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sparkleIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 15, fontWeight: '800' },
  headerSub: { fontSize: 10, marginTop: 1 },
  scrollContent: { padding: 16, paddingBottom: 30 },
  stepSection: {
    marginBottom: 16,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  stepHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepTitle: { fontSize: 12, fontWeight: '700', marginBottom: 10 },
  stepTip: { fontSize: 10 },
  areaGrid: { flexDirection: 'row', gap: 8 },
  areaOption: {
    flex: 1,
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
  },
  areaEmoji: { fontSize: 20, marginBottom: 4 },
  areaOptionText: { fontSize: 11, fontWeight: '700' },
  areaOptionSub: { fontSize: 8, marginTop: 2, textAlign: 'center' },
  rowTwoCols: { flexDirection: 'row', gap: 12 },
  colHalf: { flex: 1 },
  fieldLabel: { fontSize: 10, marginBottom: 8 },
  counterWrap: { flexDirection: 'row', gap: 6 },
  counterBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  counterBtnText: { fontSize: 11, fontWeight: '600' },
  interestWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  interestChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  interestIcon: { fontSize: 12 },
  interestLabel: { fontSize: 11, fontWeight: '500' },
  budgetValue: { fontSize: 13, fontWeight: '800' },
  budgetPresetsRow: { flexDirection: 'row', gap: 8 },
  presetBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  presetBtnText: { fontSize: 10, fontWeight: '600' },
  actionSection: { marginTop: 4 },
  generateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 16,
    gap: 8,
  },
  generateButtonText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  loadingWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  quoteCard: {
    marginTop: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  quoteText: { fontSize: 10, textAlign: 'center', fontStyle: 'italic' },
  disclaimerText: { fontSize: 9, textAlign: 'center', marginTop: 10, lineHeight: 14 },
  errorCard: { marginTop: 14, padding: 16, borderRadius: 16, borderWidth: 1, alignItems: 'center', gap: 6 },
  errorTitle: { fontSize: 14, fontWeight: '800' },
  errorDesc: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  errorBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, marginTop: 6 },
  errorBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  timingBanner: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 6,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  timingBannerTitle: { fontSize: 12, fontWeight: '700' },
  timingBannerDesc: { fontSize: 10, lineHeight: 15, marginTop: 2 },
  eventOptionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    gap: 6,
  },
  eventOptionText: { fontSize: 11, fontWeight: '600' },
  weatherOptionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
  },
  weatherOptionText: { fontSize: 10, fontWeight: '600' },
});
