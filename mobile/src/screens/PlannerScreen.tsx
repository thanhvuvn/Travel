import { MOCK_TRAVEL_EVENTS } from '../data/mockEvents';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
import { DailyForecast, fetchDateRangeForecast } from '../services/weatherService';
import { formatCurrency } from '../utils/format';

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(base: Date, delta: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta);
  return next;
}

function formatDisplayDate(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function formatShortIso(iso: string): string {
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}` : iso;
}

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
  const [daysInput, setDaysInput] = useState<string>('2');
  const [startDate, setStartDate] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  });
  const [calendarTarget, setCalendarTarget] = useState<'start' | 'end' | null>(null);
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [tripForecast, setTripForecast] = useState<DailyForecast[] | null>(null);
  const [loadedRange, setLoadedRange] = useState('');
  const [people, setPeople] = useState<number>(2);
  const [peopleInput, setPeopleInput] = useState<string>('2');
  const [interests, setInterests] = useState<string[]>([
    'food',
    'checkin',
    'culture',
  ]);
  const [budget, setBudget] = useState<number>(3000000);
  const [budgetInput, setBudgetInput] = useState<string>('3000000');
  const [budgetDropdownOpen, setBudgetDropdownOpen] = useState<boolean>(false);

  const updateDays = (next: number) => {
    const clamped = Math.min(7, Math.max(1, Math.round(next)));
    setDays(clamped);
    setDaysInput(String(clamped));
  };

  const handleDaysText = (raw: string) => {
    const clean = raw.replace(/[^0-9]/g, '');
    setDaysInput(clean);
    const parsed = parseInt(clean, 10);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      setDays(Math.min(7, parsed));
    }
  };

  const updatePeople = (next: number) => {
    const clamped = Math.min(50, Math.max(1, Math.round(next)));
    setPeople(clamped);
    setPeopleInput(String(clamped));
  };

  const handlePeopleText = (raw: string) => {
    const clean = raw.replace(/[^0-9]/g, '');
    setPeopleInput(clean);
    const parsed = parseInt(clean, 10);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      setPeople(Math.min(50, parsed));
    }
  };

  const updateBudget = (next: number) => {
    const clamped = Math.max(0, Math.round(next));
    setBudget(clamped);
    setBudgetInput(String(clamped));
    setBudgetDropdownOpen(false);
  };

  const handleBudgetText = (raw: string) => {
    const clean = raw.replace(/[^0-9]/g, '');
    setBudgetInput(clean);
    const parsed = parseInt(clean, 10);
    setBudget(Number.isNaN(parsed) ? 0 : parsed);
  };
  const [selectedEvent, setSelectedEvent] = useState<string>('none');
  const [selectedWeather, setSelectedWeather] = useState<WeatherCondition>(weatherCondition);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingTextIndex, setLoadingTextIndex] = useState<number>(0);

  const endDate = addDays(startDate, Math.max(0, days - 1));
  const startIso = toIsoDate(startDate);
  const endIso = toIsoDate(endDate);

  const openCalendar = (target: 'start' | 'end') => {
    const ref = target === 'start' ? startDate : endDate;
    setCalendarMonth(new Date(ref.getFullYear(), ref.getMonth(), 1));
    setCalendarTarget(target);
  };

  const handlePickCalendarDate = (picked: Date) => {
    if (calendarTarget === 'start') {
      setStartDate(picked);
      setCalendarTarget(null);
      return;
    }
    if (calendarTarget === 'end') {
      const diffMs = picked.getTime() - startDate.getTime();
      const diffDays = Math.round(diffMs / 86400000) + 1;
      if (diffDays < 1) {
        setStartDate(picked);
        updateDays(1);
      } else {
        updateDays(diffDays);
      }
      setCalendarTarget(null);
    }
  };

  const calendarCells = (() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDayOfWeek = (new Date(year, month, 1).getDay() + 6) % 7; // Mon = 0 .. Sun = 6
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = [];
    for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  })();

  const todayMidnight = (() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  })();

  useEffect(() => {
    let mounted = true;

    void fetchDateRangeForecast(area, startIso, endIso).then((list) => {
      if (!mounted) return;
      setLoadedRange(area+startIso+endIso);
      setTripForecast(list);
      if (list && list.length > 0) {
        const hasRain = list.some((d) => d.condition === 'rainy' || d.rainChance >= 60);
        const sunnyCount = list.filter((d) => d.condition === 'sunny').length;
        if (hasRain) setSelectedWeather('rainy');
        else if (sunnyCount >= Math.ceil(list.length / 2)) setSelectedWeather('sunny');
        else setSelectedWeather('cloudy');
      }
    });
    return () => {
      mounted = false;
    };
  }, [area, startIso, endIso]);

  const loadingForecast = loadedRange !== area+startIso+endIso;
  const interestOptions = [
    { key: 'food', label: isVietnamese ? 'Ẩm thực đặc sản' : 'Local Cuisine', icon: '🍜' },
    { key: 'checkin', label: isVietnamese ? 'Sống ảo / Check-in' : 'Photo Spots', icon: '📸' },
    { key: 'beach', label: isVietnamese ? 'Tắm biển & Thư giãn' : 'Beach & Relax', icon: '🏖️' },
    { key: 'culture', label: isVietnamese ? 'Di tích & Lịch sử' : 'Culture & Heritage', icon: '🏮' },
    { key: 'cafe', label: isVietnamese ? 'Cà phê view đẹp' : 'Scenic Cafes', icon: '☕' },
  ];

  const budgetPresets = [1000000, 1500000, 3000000, 5000000, 8000000, 10000000, 15000000];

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
        startDate: startIso,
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
            { backgroundColor: theme.isDark ? '#342B22' : '#FFF6DC', borderLeftColor: theme.amber },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <Ionicons name="sunny" size={18} color={theme.isDark ? '#FFD483' : '#92520A'} />
            <Text style={[styles.timingBannerTitle, { color: theme.isDark ? '#FFD483' : '#824208' }]}>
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
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isSelected }}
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
                  {isSelected && (
                    <Ionicons name="checkmark-circle" size={16} color={theme.primaryLight} style={styles.areaCheck} />
                  )}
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
          {/* CHỌN NGÀY ĐI & NGÀY VỀ (BẤM MỞ LỊCH THÁNG) */}
          <View style={[styles.rowTwoCols, { marginBottom: 12 }]}>
            <View style={styles.colHalf}>
              <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
                {isVietnamese ? '📅 Ngày đi' : '📅 Start Date'}
              </Text>
              <TouchableOpacity
                style={[styles.datePickerBtn, { backgroundColor: theme.bg, borderColor: theme.border }]}
                onPress={() => openCalendar('start')}
                activeOpacity={0.8}
              >
                <Text style={[styles.dateText, { color: theme.text }]} numberOfLines={1}>
                  {formatDisplayDate(startDate)}
                </Text>
                <Ionicons name="chevron-down" size={14} color={theme.textSub} />
              </TouchableOpacity>
            </View>

            <View style={styles.colHalf}>
              <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
                {isVietnamese ? '🏁 Ngày về' : '🏁 End Date'}
              </Text>
              <TouchableOpacity
                style={[styles.datePickerBtn, { backgroundColor: theme.bg, borderColor: theme.border }]}
                onPress={() => openCalendar('end')}
                activeOpacity={0.8}
              >
                <Text style={[styles.dateText, { color: theme.text }]} numberOfLines={1}>
                  {formatDisplayDate(endDate)}
                </Text>
                <Ionicons name="chevron-down" size={14} color={theme.textSub} />
              </TouchableOpacity>
            </View>
          </View>

          {/* DỰ BÁO THỜI TIẾT THẬT THEO NGÀY CHUYẾN ĐI */}
          <View style={[styles.forecastBox, { backgroundColor: theme.bg, borderColor: theme.border }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: theme.text }}>
                {isVietnamese ? '🌤️ Dự báo thời tiết chuyến đi' : '🌤️ Trip Weather Forecast'}
              </Text>
              <Text style={{ fontSize: 10, fontWeight: '700', color: theme.emerald }}>
                {loadingForecast
                  ? isVietnamese ? 'Đang tải...' : 'Loading...'
                  : tripForecast
                  ? 'Open-Meteo LIVE'
                  : isVietnamese ? 'Ngoài 16 ngày' : 'Beyond 16 days'}
              </Text>
            </View>
            {!loadingForecast && tripForecast && tripForecast.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {tripForecast.map((f) => (
                  <View
                    key={f.date}
                    style={[
                      styles.forecastDayPill,
                      {
                        backgroundColor: theme.surface,
                        borderColor: f.condition === 'rainy' ? theme.primaryLight : theme.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 10, fontWeight: '800', color: theme.text }}>
                      {formatShortIso(f.date)}
                    </Text>
                    <Text style={{ fontSize: 16, marginVertical: 2 }}>
                      {f.condition === 'sunny' ? '☀️' : f.condition === 'rainy' ? '🌧️' : '⛅'}
                    </Text>
                    <Text style={{ fontSize: 10, fontWeight: '700', color: theme.text }}>
                      {f.tempMin}°–{f.tempMax}°C
                    </Text>
                    <Text style={{ fontSize: 9, color: f.rainChance >= 60 ? theme.primaryLight : theme.textSub }}>
                      💧 {f.rainChance}%
                    </Text>
                  </View>
                ))}
              </ScrollView>
            ) : !loadingForecast ? (
              <Text style={{ fontSize: 10, color: theme.textMuted }}>
                {isVietnamese
                  ? 'Dự báo chi tiết hỗ trợ trong 16 ngày tới. Bạn vẫn có thể chọn ưu tiên thời tiết ở Bước 5.'
                  : 'Detailed forecast covers the next 16 days. You can pick a weather preference in Step 5.'}
              </Text>
            ) : null}
          </View>

          <View style={styles.rowTwoCols}>
            <View style={styles.colHalf}>
              <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
                {t('planner_days')} (1–7)
              </Text>
              <View style={[styles.stepperBox, { backgroundColor: theme.bg, borderColor: theme.border }]}>
                <TouchableOpacity
                  style={[styles.stepperBtn, { borderRightColor: theme.border }]}
                  onPress={() => updateDays(days - 1)}
                  disabled={days <= 1}
                >
                  <Ionicons name="remove" size={16} color={days <= 1 ? theme.textSub : theme.primaryLight} />
                </TouchableOpacity>
                <TextInput
                  style={[styles.stepperInput, { color: theme.text }]}
                  value={daysInput}
                  onChangeText={handleDaysText}
                  onBlur={() => setDaysInput(String(days))}
                  keyboardType="number-pad"
                  maxLength={2}
                  textAlign="center"
                />
                <TouchableOpacity
                  style={[styles.stepperBtn, { borderLeftColor: theme.border }]}
                  onPress={() => updateDays(days + 1)}
                  disabled={days >= 7}
                >
                  <Ionicons name="add" size={16} color={days >= 7 ? theme.textSub : theme.primaryLight} />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.colHalf}>
              <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
                {t('planner_people')} (1–50)
              </Text>
              <View style={[styles.stepperBox, { backgroundColor: theme.bg, borderColor: theme.border }]}>
                <TouchableOpacity
                  style={[styles.stepperBtn, { borderRightColor: theme.border }]}
                  onPress={() => updatePeople(people - 1)}
                  disabled={people <= 1}
                >
                  <Ionicons name="remove" size={16} color={people <= 1 ? theme.textSub : theme.primaryLight} />
                </TouchableOpacity>
                <TextInput
                  style={[styles.stepperInput, { color: theme.text }]}
                  value={peopleInput}
                  onChangeText={handlePeopleText}
                  onBlur={() => setPeopleInput(String(people))}
                  keyboardType="number-pad"
                  maxLength={2}
                  textAlign="center"
                />
                <TouchableOpacity
                  style={[styles.stepperBtn, { borderLeftColor: theme.border }]}
                  onPress={() => updatePeople(people + 1)}
                  disabled={people >= 50}
                >
                  <Ionicons name="add" size={16} color={people >= 50 ? theme.textSub : theme.primaryLight} />
                </TouchableOpacity>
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

          <View style={[styles.budgetInputRow, { marginTop: 10 }]}>
            <View style={[styles.budgetInputWrap, { backgroundColor: theme.bg, borderColor: theme.border }]}>
              <Ionicons name="wallet-outline" size={16} color={theme.amber} />
              <TextInput
                style={[styles.budgetTextInput, { color: theme.text }]}
                value={budgetInput}
                onChangeText={handleBudgetText}
                onBlur={() => setBudgetInput(String(budget))}
                keyboardType="number-pad"
                placeholder={isVietnamese ? 'Nhập số tiền (VNĐ)...' : 'Enter budget (VND)...'}
                placeholderTextColor={theme.textSub}
              />
              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textSub }}>đ</Text>
            </View>

            <TouchableOpacity
              style={[
                styles.budgetDropdownBtn,
                {
                  backgroundColor: budgetDropdownOpen ? theme.amberLight : theme.bg,
                  borderColor: budgetDropdownOpen ? theme.amber : theme.border,
                },
              ]}
              onPress={() => setBudgetDropdownOpen((prev) => !prev)}
              activeOpacity={0.8}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: budgetDropdownOpen ? theme.amber : theme.text }}>
                {isVietnamese ? 'Mức gợi ý' : 'Presets'}
              </Text>
              <Ionicons
                name={budgetDropdownOpen ? 'chevron-up' : 'chevron-down'}
                size={15}
                color={budgetDropdownOpen ? theme.amber : theme.textMuted}
              />
            </TouchableOpacity>
          </View>

          {budgetDropdownOpen && (
            <View style={[styles.budgetDropdownList, { backgroundColor: theme.bg, borderColor: theme.border }]}>
              {budgetPresets.map((val, idx) => {
                const isActive = budget === val;
                return (
                  <TouchableOpacity
                    key={val}
                    style={[
                      styles.budgetDropdownItem,
                      idx < budgetPresets.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.border },
                      isActive && { backgroundColor: theme.amberLight },
                    ]}
                    onPress={() => updateBudget(val)}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: isActive ? '800' : '600',
                        color: isActive ? theme.amber : theme.text,
                      }}
                    >
                      {formatCurrency(val)}
                    </Text>
                    <Text style={{ fontSize: 10, color: theme.textMuted }}>
                      {val <= 1500000
                        ? isVietnamese ? 'Tiết kiệm' : 'Budget'
                        : val <= 5000000
                        ? isVietnamese ? 'Tiêu chuẩn' : 'Standard'
                        : isVietnamese ? 'Thoải mái' : 'Comfort'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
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
                ? `Khách dùng thử: còn ${Math.max(0, GUEST_AI_LIMIT - guestUsed)}/${GUEST_AI_LIMIT} lượt tạo lịch trong 24 giờ (không lưu).`
                : `Guest trial: ${Math.max(0, GUEST_AI_LIMIT - guestUsed)}/${GUEST_AI_LIMIT} generations left per 24 hours (unsaved).`}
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
            {isVietnamese
              ? '*AI chỉ chọn các địa điểm thật trong cơ sở dữ liệu Đà Nẵng & Hội An, đảm bảo tọa độ chính xác.'
              : '*AI only picks verified real places from the Da Nang & Hoi An database with accurate GPS coordinates.'}
          </Text>
        </FadeInView>
      </ScrollView>

      {/* POPUP LỊCH CHỌN NGÀY ĐI / NGÀY VỀ */}
      <Modal
        visible={calendarTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setCalendarTarget(null)}
      >
        <View style={styles.calOverlay}>
          <View style={[styles.calCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.calHeader}>
              <Text style={[styles.calTitle, { color: theme.text }]}>
                {calendarTarget === 'start'
                  ? isVietnamese ? '📅 Chọn Ngày đi' : '📅 Pick Start Date'
                  : isVietnamese ? '🏁 Chọn Ngày về (tối đa 7 ngày)' : '🏁 Pick End Date (max 7 days)'}
              </Text>
              <TouchableOpacity onPress={() => setCalendarTarget(null)} hitSlop={8}>
                <Ionicons name="close" size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.calMonthNav}>
              <TouchableOpacity
                style={[styles.calNavBtn, { backgroundColor: theme.bg, borderColor: theme.border }]}
                onPress={() =>
                  setCalendarMonth(
                    new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1)
                  )
                }
              >
                <Ionicons name="chevron-back" size={18} color={theme.text} />
              </TouchableOpacity>
              <Text style={[styles.calMonthLabel, { color: theme.text }]}>
                {isVietnamese
                  ? `Tháng ${calendarMonth.getMonth() + 1} / ${calendarMonth.getFullYear()}`
                  : `${calendarMonth.toLocaleString('en-US', { month: 'long' })} ${calendarMonth.getFullYear()}`}
              </Text>
              <TouchableOpacity
                style={[styles.calNavBtn, { backgroundColor: theme.bg, borderColor: theme.border }]}
                onPress={() =>
                  setCalendarMonth(
                    new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1)
                  )
                }
              >
                <Ionicons name="chevron-forward" size={18} color={theme.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.calWeekRow}>
              {(isVietnamese ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] : ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']).map(
                (w) => (
                  <Text key={w} style={[styles.calWeekLabel, { color: theme.textSub }]}>
                    {w}
                  </Text>
                )
              )}
            </View>

            <View style={styles.calGrid}>
              {calendarCells.map((cell, idx) => {
                if (!cell) return <View key={`empty-${idx}`} style={styles.calCell} />;
                const iso = toIsoDate(cell);
                const isPast = cell < todayMidnight;
                const isStart = iso === startIso;
                const isEnd = iso === endIso;
                const inRange = cell >= startDate && cell <= endDate;
                return (
                  <TouchableOpacity
                    key={iso}
                    disabled={isPast}
                    onPress={() => handlePickCalendarDate(cell)}
                    style={[
                      styles.calCell,
                      inRange && { backgroundColor: theme.blueLight },
                      (isStart || isEnd) && { backgroundColor: theme.primary, borderRadius: 10 },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        fontWeight: isStart || isEnd ? '800' : '600',
                        color: isPast
                          ? theme.border
                          : isStart || isEnd
                          ? '#fff'
                          : inRange
                          ? theme.primaryLight
                          : theme.text,
                      }}
                    >
                      {cell.getDate()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={{ fontSize: 11, color: theme.textMuted, textAlign: 'center', marginTop: 10 }}>
              {isVietnamese
                ? `Đã chọn: ${formatDisplayDate(startDate)} → ${formatDisplayDate(endDate)} (${days} ngày)`
                : `Selected: ${formatDisplayDate(startDate)} → ${formatDisplayDate(endDate)} (${days} days)`}
            </Text>
          </View>
        </View>
      </Modal>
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
  areaCheck: { position: 'absolute', right: 5, top: 5 },
  areaEmoji: { fontSize: 20, marginBottom: 4 },
  areaOptionText: { fontSize: 11, fontWeight: '700' },
  areaOptionSub: { fontSize: 10, marginTop: 2, textAlign: 'center' },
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
  // Editorial note inspired by Uiverse's alexmaracinaru/tender-fly-40.
  timingBanner: {
    marginBottom: 8,
    padding: 14,
    borderRadius: 14,
    borderLeftWidth: 4,
  },
  timingBannerTitle: { fontSize: 13, fontWeight: '800' },
  timingBannerDesc: { fontSize: 12, lineHeight: 18, marginTop: 2 },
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
  stepperBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    height: 40,
    overflow: 'hidden',
  },
  stepperBtn: {
    width: 36,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 0,
    borderRightWidth: 0,
  },
  stepperInput: {
    flex: 1,
    minWidth: 0,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
    paddingVertical: 0,
  },
  dateText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  forecastBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  forecastDayPill: {
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 68,
  },
  budgetInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  budgetInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    height: 42,
    paddingHorizontal: 10,
    gap: 6,
  },
  budgetTextInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    paddingVertical: 0,
  },
  budgetDropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 12,
    height: 42,
    paddingHorizontal: 12,
  },
  budgetDropdownList: {
    marginTop: 8,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  budgetDropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  datePickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    height: 40,
    paddingHorizontal: 8,
    gap: 4,
  },
  calOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  calCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
  },
  calHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  calTitle: { fontSize: 15, fontWeight: '800' },
  calMonthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  calNavBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calMonthLabel: { fontSize: 14, fontWeight: '800' },
  calWeekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  calWeekLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calCell: {
    width: '14.2857%',
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
