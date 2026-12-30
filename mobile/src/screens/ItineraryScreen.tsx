import { copyText, exportTrip } from '../services/exportFiles';
import { API_BASE_URL } from '../services/api';
import { StopEditor, TripTools } from '../components/TripTools';
import React, { useState } from 'react';
import {
  Image,
  Linking,
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppData } from '../context/AppDataContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlaces } from '../context/PlacesContext';
import { useTheme } from '../context/ThemeContext';
import { AccordionBox, FadeInView, ScalePress } from '../components/AnimatedUI';
import { ItineraryItem, Place } from '../types';
import { PlacesMap } from '../components/PlacesMap';
import { CarbonPrintModal } from '../components/CarbonPrintModal';
import { Alert } from '../utils/dialog';
import { formatCurrency, formatShortMoney } from '../utils/format';
import {
  estimateTravelOptions,
  getItemHoursWarning,
  inspectSchedule,
} from '../utils/scheduleValidator';

interface ItineraryScreenProps {
  onNavigateToPlanner: () => void;
  onOpenPlace: (place: Place) => void;
}

export const ItineraryScreen: React.FC<ItineraryScreenProps> = ({
  onNavigateToPlanner,
  onOpenPlace,
}) => {
  const { theme } = useTheme();
  const { isVietnamese, t } = useLanguage();
  const { user, openAuthModal } = useAuth();
  const { places } = usePlaces();
  const {
    plan,
    savedItineraries, savedItineraryId, shareTrip, syncState, retrySync,
    openSavedItinerary,
    saveCurrentPlan,
    clearPlan, deleteSavedItinerary, setExtraCost,
    moveItem,
    removeItem,
    addPlaceToDay,
    regenerateDay,
    optimizeDay,
  } = useAppData();

  const [activeDayIndex, setActiveDayIndex] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [carbonOpen, setCarbonOpen] = useState(false);
  const [splitOverride, setSplitOverride] = useState<number | null>(null);
  const splitPeople = splitOverride ?? plan?.params.people ?? 2;
  const extraCostInput = plan?.extraCost ? String(plan.extraCost) : '';
  const setExtraCostInput = (text:string) => {
    const n = Number(text.replace(/\D/g,''));
    if (n <= 2147483647) setExtraCost(n);
  };

  // ---------- TRẠNG THÁI RỖNG ----------
  if (!plan) {
    return (
      <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={[styles.emptyWrap, { flexGrow: 1 }]}>
        <View style={[styles.emptyIcon, { backgroundColor: theme.blueLight }]}>
          <Ionicons name="map-outline" size={52} color={theme.primaryLight} />
        </View>
        <Text style={[styles.emptyTitle, { color: theme.text }]}>{savedItineraries.length ? isVietnamese ? 'Lịch trình đã lưu' : 'Saved trips' : t('itin_empty_title')}</Text>
        <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
          {savedItineraries.length ? isVietnamese ? 'Chọn chuyến đi để tiếp tục hoặc tạo lịch trình mới.' : 'Open a saved trip or start another one.' : t('itin_empty_desc')}
        </Text>
        <ScalePress
          style={[styles.emptyBtn, { backgroundColor: theme.primary }]}
          onPress={onNavigateToPlanner}
        >
          <Ionicons name="sparkles" size={16} color="#fff" />
          <Text style={styles.emptyBtnText}>{t('itin_empty_btn')}</Text>
        </ScalePress>
        {syncState === 'offline' && <TouchableOpacity onPress={() => void retrySync()} style={{ padding: 10 }}>
          <Text style={{ color: theme.secondary }}>{isVietnamese ? 'Đang xem dữ liệu trên máy · Thử lại' : 'Local data · Retry'}</Text>
        </TouchableOpacity>}
        {savedItineraries.map((saved) => (
          <ScalePress
            key={saved.id}
            style={{ width: '100%', maxWidth: 420, marginTop: 10, padding: 14, borderRadius: 14, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }}
            onPress={() => { setSplitOverride(null); setActiveDayIndex(0); openSavedItinerary(saved.id); }}
          >
            <Text style={{ color: theme.text, fontWeight: '700' }}>{saved.title}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>{saved.start_date ? saved.start_date + ' · ' : ''}{saved.days} {t('itin_days')} · {formatCurrency(saved.total_cost + (saved.extra_cost ?? 0))}</Text>
          </ScalePress>
        ))}
      </ScrollView>
    );
  }

  const day = plan.days[Math.min(activeDayIndex, plan.days.length - 1)];
  const dayIndex = plan.days.indexOf(day);
  const dayCost = day.items.reduce((s, it) => s + it.est_cost, 0);
  const totalCost = plan.days.reduce((s, d) => s + d.items.reduce((a, it) => a + it.est_cost, 0), 0);
  const budget = plan.params.budget;
  const parsedExtraCost = Math.max(0, parseInt(extraCostInput.replace(/[^\d]/g, ''), 10) || 0);
  const grandTotalCost = totalCost + parsedExtraCost;
  const ratio = budget > 0 ? grandTotalCost / budget : Number(grandTotalCost > 0);
  const over = grandTotalCost > budget;
  const barColor = over ? theme.rose : ratio > 0.85 ? theme.amber : theme.emerald;

  const openMaps = (item?: ItineraryItem) => {
    let url = '';
    if (item?.place) {
      url = `https://www.google.com/maps/dir/?api=1&destination=${item.place.lat},${item.place.lng}`;
    } else if (day.items.length > 0 && day.items[0].place) {
      const first = day.items[0].place;
      const last = day.items[day.items.length - 1].place || first;
      url = `https://www.google.com/maps/dir/?api=1&origin=${first.lat},${first.lng}&destination=${last.lat},${last.lng}`;
    }
    if (url) {
      Linking.openURL(url).catch(() => Alert.alert('Thông báo', 'Không thể mở bản đồ trên thiết bị này.'));
    }
  };

  const confirmRemove = (index: number) => {
    Alert.alert(
      isVietnamese ? 'Xóa địa điểm' : 'Remove place',
      isVietnamese ? 'Bỏ địa điểm này khỏi lịch trình?' : 'Remove this stop from your itinerary?',
      [
        { text: isVietnamese ? 'Hủy' : 'Cancel', style: 'cancel' },
        { text: isVietnamese ? 'Xóa' : 'Remove', style: 'destructive', onPress: () => removeItem(dayIndex, index) },
      ]
    );
  };

  const confirmRegenerate = () => {
    Alert.alert(
      isVietnamese ? 'Tạo lại ngày này' : 'Regenerate day',
      isVietnamese
        ? `AI sẽ gợi ý lại toàn bộ các điểm của Ngày ${day.day}. Tiếp tục?`
        : `AI will suggest a fresh set of places for Day ${day.day}. Continue?`,
      [
        { text: isVietnamese ? 'Hủy' : 'Cancel', style: 'cancel' },
        { text: isVietnamese ? 'Tạo lại' : 'Regenerate', onPress: () => regenerateDay(dayIndex) },
      ]
    );
  };

  const handleSave = async () => {
    if (!user) {
      Alert.alert(
        isVietnamese ? 'Yêu cầu đăng nhập' : 'Sign in required',
        isVietnamese ? 'Bạn cần đăng nhập để lưu lịch trình.' : 'Please sign in to save your itinerary.',
        [
          { text: isVietnamese ? 'Để sau' : 'Later', style: 'cancel' },
          { text: isVietnamese ? 'Đăng nhập ngay' : 'Sign In', onPress: () => openAuthModal('login') },
        ]
      );
      return;
    }
    try {
      const ok = await saveCurrentPlan();
      if (ok) {
        Alert.alert(
          isVietnamese ? 'Đã lưu!' : 'Saved!',
          isVietnamese
            ? 'Lịch trình đã được lưu vào tài khoản của bạn trên hệ thống.'
            : 'Your itinerary has been saved to your account.'
        );
      }
    } catch (error) {
      Alert.alert(
        isVietnamese ? 'Lỗi lưu lịch trình' : 'Failed to save',
        error instanceof Error ? error.message : isVietnamese ? 'Vui lòng thử lại sau.' : 'Please try again later.'
      );
    }
  };

  // Địa điểm có thể thêm: active, chưa có trong ngày, ưu tiên cùng khu vực
  const addable = places
    .filter((p) => p.is_active && !day.items.some((it) => it.place_id === p.id))
    .sort((a, b) => Number(b.area === day.area) - Number(a.area === day.area));

  // Kiểm tra cảnh báo lịch trình bất hợp lý (Tính năng 4)
  const warnings = inspectSchedule(day, grandTotalCost, budget, isVietnamese);
  const hasHoursConflict = warnings.some((w) => w.type === 'hours');
  const activeSplitPeople = Math.max(1, splitPeople);
  const perPersonCost = Math.ceil(grandTotalCost / activeSplitPeople);
  const savedTrip = savedItineraries.find(t => t.id === savedItineraryId);
  const shareKey = savedTrip?.share_key;
  const shareUrl = shareKey ? (savedTrip?.share_base || API_BASE_URL) + '/itineraries/shared/' + shareKey : '';
  const changeSharing = async () => {
    if (!savedItineraryId) { await handleSave(); return; }
    setSharing(true);
    try { await shareTrip(savedItineraryId, !shareKey); }
    catch (error) { Alert.alert(isVietnamese ? 'Chia sẻ thất bại' : 'Sharing failed', String(error)); }
    finally { setSharing(false); }
  };

  // Tạo nội dung chia sẻ lịch trình (Tính năng 5)
  const buildShareText = (): string => {
    const lines: string[] = [
      `🌴 LỊCH TRÌNH DU LỊCH ĐÀ NẴNG - HỘI AN (${plan.params.days} NGÀY • ${activeSplitPeople} NGƯỜI)`,
      `💰 Chi phí lịch trình: ${formatCurrency(totalCost)} / Ngân sách ${formatCurrency(budget)}`,
    ];
    if (plan.params.startDate) lines.push("Ngày đi · " + plan.params.startDate);
    if (parsedExtraCost > 0) {
      lines.push(`🏨 Chi phí chung phát sinh (khách sạn, thuê xe...): ${formatCurrency(parsedExtraCost)}`);
      lines.push(`🧾 Tổng chi phí nhóm: ${formatCurrency(grandTotalCost)}`);
    }
    lines.push(`👥 Chia đều (${activeSplitPeople} người): ~${formatCurrency(perPersonCost)}/người`);
    lines.push(`----------------------------------------`);
    plan.days.forEach((d) => {
      const dCost = d.items.reduce((s, it) => s + it.est_cost, 0);
      lines.push(
        `\n📅 NGÀY ${d.day} (${d.area === 'danang' ? 'Đà Nẵng' : 'Hội An'}) - ${formatCurrency(dCost)}:`
      );
      d.items.forEach((it, idx) => {
        lines.push(
          `  ${idx + 1}. [${it.time}] ${it.place?.name ?? it.place_id} (${formatCurrency(it.est_cost)})`
        );
      });
    });
    if (shareUrl) lines.push(`\n🔗 Xem bản đồ & lịch trình trên Vivu AI: ${shareUrl}`);
    return lines.join('\n');
  };

  const handleCopySplitSummary = async () => {
    const lines = [
      isVietnamese
        ? `💸 BẢNG CHIA TIỀN CHUYẾN ĐI ĐÀ NẴNG - HỘI AN (${plan.params.days} ngày)`
        : `💸 GROUP EXPENSE SPLIT — DA NANG - HOI AN (${plan.params.days} days)`,
      isVietnamese
        ? `• Chi phí lịch trình: ${formatCurrency(totalCost)}`
        : `• Itinerary cost: ${formatCurrency(totalCost)}`,
      ...(parsedExtraCost > 0
        ? [
            isVietnamese
              ? `• Chi phí phát sinh (khách sạn, thuê xe...): ${formatCurrency(parsedExtraCost)}`
              : `• Extra group costs (hotel, motorbike...): ${formatCurrency(parsedExtraCost)}`,
          ]
        : []),
      isVietnamese
        ? `• Tổng cộng: ${formatCurrency(grandTotalCost)}`
        : `• Grand total: ${formatCurrency(grandTotalCost)}`,
      isVietnamese
        ? `• Số người chia: ${activeSplitPeople} người`
        : `• Split between: ${activeSplitPeople} people`,
      isVietnamese
        ? `👉 MỖI NGƯỜI CẦN GÓP: ${formatCurrency(perPersonCost)}`
        : `👉 EACH PERSON PAYS: ${formatCurrency(perPersonCost)}`,
    ].join('\n');

    try {
      if (await copyText(lines)) {
        Alert.alert(
          isVietnamese ? 'Đã sao chép!' : 'Copied!',
          isVietnamese
            ? 'Bảng chia tiền đã được sao chép vào Clipboard để gửi vào nhóm Zalo / Messenger.'
            : 'Expense split summary copied to clipboard.'
        );
        return;
      }
      await Share.share({ message: lines });
    } catch {
      Alert.alert(isVietnamese ? 'Bảng chia tiền' : 'Split summary', lines);
    }
  };

  const handleNativeShare = async () => {
    const text = buildShareText();
    try {
      await Share.share({
        title: 'Lịch trình du lịch Đà Nẵng - Hội An (Vivu AI)',
        message: text,
        url: shareUrl || undefined,
      });
    } catch {
      Alert.alert('Thông báo', 'Không thể mở hộp thoại chia sẻ trên thiết bị này.');
    }
  };

  const handleCopyShare = async () => {
    const text = buildShareText();
    try {
      if (await copyText(text)) {
        Alert.alert(
          'Đã sao chép!',
          'Nội dung lịch trình đã được lưu vào Clipboard. Bạn có thể dán ngay vào nhóm Zalo / Messenger.'
        );
        return;
      }
    } catch {
      // fallback below
    }
    Alert.alert('Nội dung chia sẻ', text);
  };

  const handlePrintPdf = async () => {
    try { await exportTrip(buildShareText()); }
    catch (e) { Alert.alert('PDF', e instanceof Error ? e.message : 'Không thể xuất PDF.'); }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      {/* NGÂN SÁCH */}
      <View style={[styles.budgetBar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <View style={styles.budgetTop}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={[styles.budgetLabel, { color: theme.textSub }]}>
              {t('itin_total_cost')} • {plan.params.days} {t('itin_days')} • {activeSplitPeople} {t('itin_people')} (~{formatShortMoney(perPersonCost)}{t('itin_per_person')})
            </Text>
            <Text style={[styles.budgetValue, { color: over ? theme.rose : theme.text }]}>
              {formatShortMoney(grandTotalCost)}{' '}
              <Text style={[styles.budgetOf, { color: theme.textMuted }]}>/ {formatShortMoney(budget)}</Text>
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 6 }}>
            <View style={[styles.statusPill, { backgroundColor: over ? theme.roseLight : theme.emeraldLight }]}>
              <Ionicons name={over ? 'warning' : 'checkmark-circle'} size={13} color={over ? theme.rose : theme.emerald} />
              <Text style={[styles.statusPillText, { color: over ? theme.rose : theme.emerald }]}>
                {over ? `${t('itin_over')} ${formatShortMoney(grandTotalCost - budget)}` : `${t('itin_left')} ${formatShortMoney(budget - grandTotalCost)}`}
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.splitTriggerBtn, { backgroundColor: theme.blueLight, borderColor: theme.primaryLight }]}
              onPress={() => setSplitOpen(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="calculator-outline" size={12} color={theme.primary} />
              <Text style={{ fontSize: 10, fontWeight: '700', color: theme.primary }}>
                {isVietnamese ? 'Chia tiền nhóm' : 'Split Bill'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
        <View style={[styles.progressTrack, { backgroundColor: theme.border }]}>
          <View style={[styles.progressFill, { width: `${Math.min(ratio, 1) * 100}%`, backgroundColor: barColor }]} />
        </View>
      </View>

      {/* BẢN ĐỒ MÔ PHỎNG */}
      <View style={[styles.mapContainer, { borderBottomColor: theme.border }]}>
        <View style={[styles.mapBg, { backgroundColor: theme.isDark ? '#0F1E36' : '#E0F2FE' }]} />
        <View style={styles.mapTop}>
          <View style={[styles.mapPill, { backgroundColor: theme.isDark ? 'rgba(15,23,42,0.85)' : 'rgba(255,255,255,0.92)' }]}>
            <Ionicons name="map-outline" size={12} color={theme.accent} />
            <Text style={[styles.mapPillText, { color: theme.text }]}>OpenStreetMap</Text>
          </View>
          <View style={[styles.areaBadge, { backgroundColor: theme.primary }]}>
            <Text style={styles.areaBadgeText}>
              {day.area === 'danang' ? (isVietnamese ? 'Đà Nẵng' : 'Da Nang') : isVietnamese ? 'Hội An' : 'Hoi An'}
            </Text>
          </View>
        </View>
        {day.items.map((it, idx) => (
          <TouchableOpacity
            key={it.id}
            style={[styles.pinWrap, { left: `${10 + idx * 17}%`, top: `${30 + (idx % 2 === 0 ? 0 : 28)}%` }]}
            onPress={() => openMaps(it)}
          >
            <View style={[styles.pin, { backgroundColor: theme.primary }]}>
              <Text style={styles.pinNum}>{idx + 1}</Text>
            </View>
            <View style={styles.pinCallout}>
              <Text style={styles.pinCalloutText} numberOfLines={1}>{it.place?.name}</Text>
            </View>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={[styles.dirBtn, { backgroundColor: theme.primary }]} onPress={() => openMaps()}>
          <Ionicons name="navigate" size={13} color="#fff" />
          <Text style={styles.dirBtnText}>{t('itin_maps_btn')}</Text>
        </TouchableOpacity>
      </View>

      {/* TAB NGÀY */}
      <View style={[styles.dayTabsBar, { backgroundColor: theme.navBg, borderBottomColor: theme.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {plan.days.map((d, i) => {
            const active = i === dayIndex;
            return (
              <TouchableOpacity
                key={d.day}
                style={[
                  styles.dayTab,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                  active && { backgroundColor: theme.primary, borderColor: theme.primary },
                ]}
                onPress={() => setActiveDayIndex(i)}
              >
                <Text style={[styles.dayTabText, { color: active ? '#fff' : theme.textMuted }]}>
                  {t('itin_day_prefix')} {d.day} ({d.area === 'danang' ? (isVietnamese ? 'ĐN' : 'DN') : 'HA'})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
          <Text style={{ fontSize: 8, color: theme.textSub }}>{t('itin_day_cost')}</Text>
          <Text style={{ fontSize: 11, fontWeight: '800', color: theme.amber }}>{formatShortMoney(dayCost)}</Text>
        </View>
      </View>

      {/* TIMELINE */}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.timelineScroll} showsVerticalScrollIndicator={false}>
        {plan.fallback && <Text style={{ color: theme.secondary, marginBottom: 10 }}>{isVietnamese ? 'Gemini chưa trả được kết quả. Lịch trình này dùng thuật toán gợi ý dự phòng.' : 'Gemini was unavailable. This plan uses local recommendations.'}</Text>}
        {!!savedItineraryId && <TouchableOpacity style={{alignSelf:'flex-start', paddingVertical:8}} onPress={clearPlan}><Text style={{color:theme.primaryLight}}>‹ {isVietnamese?'Lịch trình đã lưu':'Saved trips'}</Text></TouchableOpacity>}
        <TripTools dayIndex={dayIndex} navigate={openMaps} />
        <PlacesMap route places={day.items.map(item => places.find(p => p.id === item.place_id) ?? item.place).filter((p): p is Place => !!p)} />
        {/* Công cụ chỉnh sửa ngày */}
        <View style={styles.toolRow}>
          <TouchableOpacity
            style={[
              styles.toolBtn,
              {
                backgroundColor: theme.primary,
                borderColor: '#1D4ED8',
                borderBottomWidth: 3,
              },
            ]}
            onPress={() => setAddOpen(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="add-circle" size={15} color="#fff" />
            <Text style={[styles.toolBtnText, { color: '#fff' }]}>{t('itin_add_place')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toolBtn, { backgroundColor: theme.amberLight, borderColor: theme.amber }]}
            onPress={confirmRegenerate}
          >
            <Ionicons name="refresh" size={15} color={theme.amber} />
            <Text style={[styles.toolBtnText, { color: theme.amber }]}>{t('itin_regen_day')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.toolBtn,
              {
                backgroundColor: theme.isDark ? '#1E293B' : '#10101D',
                borderColor: '#353549',
                borderBottomWidth: 3,
              },
            ]}
            onPress={() => setCarbonOpen(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="receipt-outline" size={14} color="#93C5FD" />
            <Text style={[styles.toolBtnText, { color: '#F8FAFC' }]}>
              {isVietnamese ? 'In phiếu' : 'Receipt'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* TÍNH NĂNG 4: TRỢ LÝ KIỂM TRA LỊCH TRÌNH BẤT HỢP LÝ (ACCORDION #12) */}
        {day.items.length > 0 && (
          warnings.length > 0 ? (
            <AccordionBox
              title={
                isVietnamese
                  ? `Phát hiện ${warnings.length} điểm cần lưu ý trong lịch trình`
                  : `Found ${warnings.length} schedule notice(s)`
              }
              subtitle={isVietnamese ? 'Nhấn để mở rộng chi tiết cảnh báo' : 'Tap to expand warning details'}
              icon="alert-circle"
              accentColor={theme.amber}
              bgColor={theme.surface}
              borderColor={theme.amber}
              textColor={theme.text}
              defaultExpanded={true}
              rightAction={
                hasHoursConflict ? (
                  <ScalePress
                    style={[styles.autoFixBtn, { backgroundColor: theme.amber }]}
                    onPress={() => {
                      const fixed = optimizeDay(dayIndex);
                      if (!fixed) {
                        Alert.alert(isVietnamese ? 'Chưa thể sửa giờ' : 'No schedule found',
                          isVietnamese ? 'Không đủ thời gian theo thứ tự hiện tại. Hãy đổi thứ tự hoặc chuyển một điểm sang ngày khác.' : 'Try reordering stops or moving one to another day.');
                      } else {
                        Alert.alert(isVietnamese ? 'Đã điều chỉnh giờ' : 'Times updated',
                          isVietnamese ? 'Đã giữ nguyên thứ tự và thời lượng từng điểm, có tính thời gian di chuyển.' : 'Stop order and duration preserved, including time for travel.');
                      }
                    }}
                  >
                    <Ionicons name="flash" size={11} color="#fff" />
                    <Text style={styles.autoFixBtnText}>{t('itin_auto_fix')}</Text>
                  </ScalePress>
                ) : undefined
              }
            >
              <View style={{ gap: 6 }}>
                {warnings.map((w) => (
                  <View
                    key={w.id}
                    style={[
                      styles.warningRow,
                      {
                        backgroundColor: w.severity === 'high' ? theme.roseLight : theme.amberLight,
                      },
                    ]}
                  >
                    <Ionicons
                      name={
                        w.type === 'hours'
                          ? 'time-outline'
                          : w.type === 'distance'
                          ? 'car-outline'
                          : 'wallet-outline'
                      }
                      size={13}
                      color={w.severity === 'high' ? theme.rose : theme.secondary}
                      style={{ marginTop: 1 }}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color: w.severity === 'high' ? theme.rose : theme.secondary,
                        }}
                      >
                        {w.title}
                      </Text>
                      <Text
                        style={{
                          fontSize: 10,
                          color: theme.text,
                          lineHeight: 14,
                          marginTop: 1,
                        }}
                      >
                        {w.detail}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </AccordionBox>
          ) : (
            <FadeInView
              style={[
                styles.validScheduleBar,
                { backgroundColor: theme.emeraldLight, borderColor: theme.emerald },
              ]}
            >
              <Ionicons name="checkmark-done-circle" size={15} color={theme.emerald} />
              <Text style={[styles.validScheduleText, { color: theme.emerald }]}>
                {t('itin_valid_bar')}
              </Text>
            </FadeInView>
          )
        )}

        {day.items.length === 0 ? (
          <View style={[styles.dayEmpty, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="calendar-outline" size={30} color={theme.textSub} />
            <Text style={[styles.dayEmptyText, { color: theme.textMuted }]}>
              {isVietnamese
                ? 'Ngày này chưa có điểm nào. Bấm "Thêm điểm" hoặc "Tạo lại ngày này".'
                : 'No stops for this day yet. Tap "Add place" or "Regenerate day".'}
            </Text>
          </View>
        ) : (
          day.items.map((item, index) => {
            const first = index === 0;
            const last = index === day.items.length - 1;
            const hoursConflict = getItemHoursWarning(item, isVietnamese);
            const travelOpts = index > 0 ? estimateTravelOptions(day.items[index - 1], item) : null;
            const isFar = !!travelOpts && travelOpts.roadKm >= 12;

            return (
              <FadeInView
                key={item.id}
                triggerKey={`${day.day}-${day.items.length}`}
                delay={index * 65}
                duration={280}
                slideOffset={12}
              >
                {/* Dải nối lộ trình giữa 2 điểm: Grab / xe máy */}
                {index > 0 && !travelOpts && (
                  <Text style={{color:theme.textMuted,fontSize:12,paddingVertical:8}}>
                    {isVietnamese ? 'Chưa có tuyến đường bộ · Kiểm tra đường đi trước khi khởi hành' : 'No road route · Check directions before leaving'}
                  </Text>
                )}
                {travelOpts && (
                  <View
                    style={[
                      styles.farNoticeRow,
                      {
                        backgroundColor: isFar ? theme.amberLight : theme.surface,
                        borderColor: isFar ? theme.amber : theme.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={isFar ? 'warning-outline' : 'navigate-outline'}
                      size={12}
                      color={isFar ? theme.secondary : theme.textSub}
                    />
                    <Text
                      style={[
                        styles.farNoticeText,
                        { color: isFar ? theme.secondary : theme.textMuted },
                      ]}
                    >
                      ≈ {travelOpts.roadKm.toFixed(1)} km • 🚗 Grab ~{travelOpts.carMinutes}
                      {isVietnamese ? 'p' : 'm'} (~{formatShortMoney(travelOpts.carCost)}) • 🛵{' '}
                      {isVietnamese ? 'Xe máy' : 'Bike'} ~{travelOpts.bikeMinutes}
                      {isVietnamese ? 'p' : 'm'} (~{formatShortMoney(travelOpts.bikeCost)})
                      {isFar ? (isVietnamese ? ' • Khá xa' : ' • Far') : ''}
                    </Text>
                  </View>
                )}

                <View style={styles.timelineRow}>
                  <View style={styles.indicatorCol}>
                    <View
                      style={[
                        styles.numBadge,
                        {
                          backgroundColor: hoursConflict ? theme.roseLight : theme.blueLight,
                          borderColor: hoursConflict ? theme.rose : theme.primaryLight,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.numText,
                          { color: hoursConflict ? theme.rose : theme.primaryLight },
                        ]}
                      >
                        {index + 1}
                      </Text>
                    </View>
                    {!last && <View style={[styles.line, { backgroundColor: theme.border }]} />}
                  </View>

                  <View
                    style={[
                      styles.card,
                      {
                        backgroundColor: theme.surface,
                        borderColor: hoursConflict ? theme.rose : theme.border,
                      },
                    ]}
                  >
                    <View style={styles.cardHeader}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                        <View
                          style={[
                            styles.timeTag,
                            { backgroundColor: hoursConflict ? theme.roseLight : theme.blueLight },
                          ]}
                        >
                          <Ionicons
                            name="time-outline"
                            size={11}
                            color={hoursConflict ? theme.rose : theme.primaryLight}
                          />
                          <Text
                            style={[
                              styles.timeTagText,
                              { color: hoursConflict ? theme.rose : theme.primaryLight },
                            ]}
                          >
                            {item.time}
                          </Text>
                        </View>
                        {item.place && (
                          <Text style={{ fontSize: 9, color: theme.textSub }} numberOfLines={1}>
                            {isVietnamese ? 'Mở:' : 'Open:'} {item.place.open_hours}
                          </Text>
                        )}
                      </View>
                      <View style={{ flexDirection: 'row', gap: 4 }}>
                        {!first && (
                          <TouchableOpacity
                            style={[styles.miniBtn, { backgroundColor: theme.bg }]}
                            onPress={() => moveItem(dayIndex, index, 'up')}
                          >
                            <Ionicons name="arrow-up" size={12} color={theme.textMuted} />
                          </TouchableOpacity>
                        )}
                        {!last && (
                          <TouchableOpacity
                            style={[styles.miniBtn, { backgroundColor: theme.bg }]}
                            onPress={() => moveItem(dayIndex, index, 'down')}
                          >
                            <Ionicons name="arrow-down" size={12} color={theme.textMuted} />
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          style={[styles.miniBtn, { backgroundColor: theme.roseLight }]}
                          onPress={() => confirmRemove(index)}
                        >
                          <Ionicons name="trash-outline" size={12} color={theme.rose} />
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Badge cảnh báo lệch giờ mở cửa ngay trên thẻ */}
                    {hoursConflict && (
                      <View
                        style={[
                          styles.inlineConflictBadge,
                          { backgroundColor: theme.roseLight },
                        ]}
                      >
                        <Ionicons name="alert-circle" size={12} color={theme.rose} />
                        <Text style={[styles.inlineConflictText, { color: theme.rose }]}>
                          {hoursConflict}
                        </Text>
                      </View>
                    )}

                    <TouchableOpacity
                      style={styles.cardMain}
                      activeOpacity={0.8}
                      onPress={() => item.place && onOpenPlace(item.place)}
                    >
                      {item.place && <Image source={{ uri: item.place.image }} style={styles.thumb} />}
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.cardTitle, { color: theme.text }]}>
                          {item.place?.name}
                        </Text>
                        <Text
                          style={[styles.cardNote, { color: theme.textMuted }]}
                          numberOfLines={2}
                        >
                          {item.note}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={theme.textSub} />
                    </TouchableOpacity>

                    <StopEditor dayIndex={dayIndex} index={index} />
                    <View style={[styles.cardFooter, { borderTopColor: theme.border }]}>
                      <Text style={{ fontSize: 10, color: theme.textSub }}>
                        {t('itin_est_cost')}{' '}
                        <Text style={{ color: theme.emerald, fontWeight: '700' }}>
                          {formatCurrency(item.est_cost)}
                        </Text>
                      </Text>
                      <TouchableOpacity style={styles.navLink} onPress={() => openMaps(item)}>
                        <Ionicons name="location-outline" size={12} color={theme.accent} />
                        <Text style={{ fontSize: 10, color: theme.accent, fontWeight: '600' }}>
                          {t('itin_directions')}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </FadeInView>
            );
          })
        )}
      </ScrollView>

      {/* FOOTER */}
      <View style={[styles.footerBar, { backgroundColor: theme.navBg, borderTopColor: theme.border }]}>
        <ScalePress style={[styles.saveBtn, { backgroundColor: theme.primary }]} onPress={handleSave}>
          <Ionicons name="bookmark" size={16} color="#fff" />
          <Text style={styles.saveBtnText}>{t('itin_save')}</Text>
        </ScalePress>
        <ScalePress
          style={[
            styles.shareBtn,
            { backgroundColor: theme.blueLight, borderColor: theme.primaryLight },
          ]}
          onPress={() => setShareOpen(true)}
        >
          <Ionicons name="share-social" size={16} color={theme.primaryLight} />
          <Text style={[styles.shareBtnText, { color: theme.primaryLight }]}>{t('itin_share')}</Text>
        </ScalePress>
        <ScalePress
          style={[styles.iconBtn, { backgroundColor: theme.roseLight, borderColor: theme.rose }]}
          onPress={() =>
            Alert.alert(
              isVietnamese ? 'Xóa lịch trình' : 'Delete itinerary',
              savedItineraryId ? (isVietnamese ? 'Xóa vĩnh viễn bản đã lưu và vô hiệu hóa liên kết chia sẻ?' : 'Permanently delete this saved trip and revoke its link?') : (isVietnamese ? 'Xóa bản nháp này?' : 'Delete this draft?'),
              [
                { text: isVietnamese ? 'Hủy' : 'Cancel', style: 'cancel' },
                { text: isVietnamese ? 'Xóa' : 'Delete', style: 'destructive', onPress: async () => {
                  if (!savedItineraryId) return clearPlan();
                  try { await deleteSavedItinerary(savedItineraryId); }
                  catch (e) { Alert.alert(isVietnamese ? 'Chưa xóa được' : 'Delete failed',String(e)); }
                } },
              ]
            )
          }
        >
          <Ionicons name="trash-outline" size={18} color={theme.rose} />
        </ScalePress>
      </View>

      {/* MODAL THÊM ĐIỂM */}
      <Modal visible={addOpen} transparent animationType="slide" onRequestClose={() => setAddOpen(false)}>
        <View style={styles.overlay}>
          <View style={[styles.sheet, { backgroundColor: theme.surface }]}>
            <View style={[styles.sheetHeader, { borderBottomColor: theme.border }]}>
              <Text style={[styles.sheetTitle, { color: theme.text }]}>
                {isVietnamese ? `Thêm điểm vào Ngày ${day.day}` : `Add stop to Day ${day.day}`}
              </Text>
              <TouchableOpacity onPress={() => setAddOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }}>
              {addable.length === 0 && (
                <Text style={{ color: theme.textMuted, textAlign: 'center', padding: 20 }}>
                  {isVietnamese ? 'Không còn địa điểm nào để thêm.' : 'No more places available to add.'}
                </Text>
              )}
              {addable.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.addRow, { backgroundColor: theme.bg, borderColor: theme.border }]}
                  onPress={() => {
                    addPlaceToDay(dayIndex, p);
                    setAddOpen(false);
                  }}
                >
                  <Image source={{ uri: p.image }} style={styles.addThumb} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.addName, { color: theme.text }]} numberOfLines={1}>{p.name}</Text>
                    <Text style={{ fontSize: 10, color: theme.textSub }}>
                      {p.area === 'danang' ? (isVietnamese ? 'Đà Nẵng' : 'Da Nang') : isVietnamese ? 'Hội An' : 'Hoi An'} • {formatCurrency(p.avg_cost)} • {isVietnamese ? 'Mở:' : 'Open:'} {p.open_hours}
                    </Text>
                  </View>
                  <Ionicons name="add-circle" size={24} color={theme.primary} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {carbonOpen && <CarbonPrintModal
        visible={carbonOpen}
        day={day}
        dayCost={dayCost}
        grandTotalCost={grandTotalCost}
        splitPeople={activeSplitPeople}
        perPersonCost={perPersonCost}
        onAddPlace={() => setAddOpen(true)}
        onClose={() => setCarbonOpen(false)}
      />}

      {/* MODAL CHIA TIỀN NHÓM THEO ĐẦU NGƯỜI */}
      <Modal visible={splitOpen} transparent animationType="slide" onRequestClose={() => setSplitOpen(false)}>
        <View style={styles.overlay}>
          <View style={[styles.sheet, { backgroundColor: theme.surface, maxHeight: '88%' }]}>
            <View style={[styles.sheetHeader, { borderBottomColor: theme.border }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="calculator" size={18} color={theme.primary} />
                <Text style={[styles.sheetTitle, { color: theme.text }]}>
                  {isVietnamese ? 'Chia tiền ước tính theo đầu người' : 'Group Cost Splitter'}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSplitOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
              {/* Tổng kết nổi bật mỗi người */}
              <View
                style={[
                  styles.splitHighlightBox,
                  { backgroundColor: theme.emeraldLight, borderColor: theme.emerald },
                ]}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: theme.emerald }}>
                  {isVietnamese ? 'MỖI NGƯỜI CẦN GÓP (ƯỚC TÍNH)' : 'ESTIMATED PER PERSON'}
                </Text>
                <Text style={{ fontSize: 26, fontWeight: '900', color: theme.emerald, marginTop: 2 }}>
                  {formatCurrency(perPersonCost)}
                </Text>
                <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 4 }}>
                  {isVietnamese
                    ? `Tổng ${formatCurrency(grandTotalCost)} chia đều cho ${activeSplitPeople} người`
                    : `Total ${formatCurrency(grandTotalCost)} split evenly across ${activeSplitPeople} people`}
                </Text>
              </View>

              {/* Điều chỉnh số người chia */}
              <View style={[styles.splitRowCard, { backgroundColor: theme.bg, borderColor: theme.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: theme.text }}>
                    {isVietnamese ? 'Số người trong nhóm' : 'Number of people'}
                  </Text>
                  <Text style={{ fontSize: 11, color: theme.textSub }}>
                    {isVietnamese ? 'Tăng/giảm linh hoạt không ảnh hưởng lịch trình' : 'Adjust freely without changing your itinerary'}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <TouchableOpacity
                    style={[styles.stepperCircle, { backgroundColor: theme.surface, borderColor: theme.border }]}
                    onPress={() => setSplitOverride(Math.max(1, splitPeople - 1))}
                  >
                    <Ionicons name="remove" size={16} color={theme.text} />
                  </TouchableOpacity>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: theme.text, minWidth: 26, textAlign: 'center' }}>
                    {activeSplitPeople}
                  </Text>
                  <TouchableOpacity
                    style={[styles.stepperCircle, { backgroundColor: theme.primary, borderColor: theme.primary }]}
                    onPress={() => setSplitOverride(Math.min(50, splitPeople + 1))}
                  >
                    <Ionicons name="add" size={16} color="#fff" />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Chi phí chung phát sinh */}
              <View style={[styles.splitRowCard, { backgroundColor: theme.bg, borderColor: theme.border, flexDirection: 'column', alignItems: 'stretch', gap: 8 }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: theme.text }}>
                    {isVietnamese ? 'Chi phí chung phát sinh (VNĐ)' : 'Extra shared expenses (VND)'}
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: theme.primary }}>
                    +{formatShortMoney(parsedExtraCost)}
                  </Text>
                </View>
                <Text style={{ fontSize: 11, color: theme.textSub }}>
                  {isVietnamese
                    ? 'Cộng thêm tiền khách sạn, thuê xe máy, xăng xe, taxi chung của nhóm.'
                    : 'Add shared hotel, motorbike rental, fuel, or taxi costs.'}
                </Text>
                <TextInput
                  style={[
                    styles.splitInput,
                    { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text },
                  ]}
                  value={extraCostInput}
                  onChangeText={setExtraCostInput}
                  keyboardType="numeric"
                  placeholder={isVietnamese ? 'VD: 1500000' : 'e.g. 1500000'}
                  placeholderTextColor={theme.textSub}
                />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {[
                    { label: '0đ', val: '' },
                    { label: '+500k', val: '500000' },
                    { label: '+1tr', val: '1000000' },
                    { label: '+2tr', val: '2000000' },
                    { label: '+3tr', val: '3000000' },
                  ].map((preset) => (
                    <TouchableOpacity
                      key={preset.label}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: extraCostInput === preset.val ? theme.primary : theme.surface,
                          borderColor: extraCostInput === preset.val ? theme.primary : theme.border,
                        },
                      ]}
                      onPress={() => setExtraCostInput(preset.val)}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color: extraCostInput === preset.val ? '#fff' : theme.textMuted,
                        }}
                      >
                        {preset.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Chi tiết từng ngày */}
              <View style={[styles.splitRowCard, { backgroundColor: theme.bg, borderColor: theme.border, flexDirection: 'column', alignItems: 'stretch', gap: 6 }]}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: theme.text }}>
                  {isVietnamese ? 'Chi tiết phân bổ chi phí' : 'Cost breakdown'}
                </Text>
                {plan.days.map((d) => {
                  const dCost = d.items.reduce((s, it) => s + it.est_cost, 0);
                  const dPerPerson = Math.ceil(dCost / activeSplitPeople);
                  return (
                    <View key={d.day} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontSize: 12, color: theme.textMuted }}>
                        {t('itin_day_prefix')} {d.day} ({d.area === 'danang' ? (isVietnamese ? 'Đà Nẵng' : 'Da Nang') : isVietnamese ? 'Hội An' : 'Hoi An'})
                      </Text>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: theme.text }}>
                        {formatShortMoney(dCost)}{' '}
                        <Text style={{ fontSize: 11, color: theme.emerald }}>
                          (~{formatShortMoney(dPerPerson)}/ng)
                        </Text>
                      </Text>
                    </View>
                  );
                })}
                {parsedExtraCost > 0 && (
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontSize: 12, color: theme.textMuted }}>
                      {isVietnamese ? 'Chi phí phát sinh chung' : 'Extra shared costs'}
                    </Text>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: theme.text }}>
                      {formatShortMoney(parsedExtraCost)}{' '}
                      <Text style={{ fontSize: 11, color: theme.emerald }}>
                        (~{formatShortMoney(Math.ceil(parsedExtraCost / activeSplitPeople))}/ng)
                      </Text>
                    </Text>
                  </View>
                )}
              </View>

              <TouchableOpacity
                style={[styles.shareActionBtn, { backgroundColor: theme.primary }]}
                onPress={handleCopySplitSummary}
              >
                <Ionicons name="copy-outline" size={16} color="#fff" />
                <Text style={styles.shareActionPrimaryText}>
                  {isVietnamese
                    ? 'Sao chép bảng chia tiền (Gửi Zalo / Messenger)'
                    : 'Copy Expense Split Summary'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* TÍNH NĂNG 5: MODAL CHIA SẺ LỊCH TRÌNH (TRAVEL PASS CARD) */}
      <Modal visible={shareOpen} transparent animationType="fade" onRequestClose={() => setShareOpen(false)}>
        <View style={styles.overlay}>
          <View style={[styles.sheet, { backgroundColor: theme.surface, maxHeight: '88%' }]}>
            <View style={[styles.sheetHeader, { borderBottomColor: theme.border }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="share-social" size={18} color={theme.primaryLight} />
                <Text style={[styles.sheetTitle, { color: theme.text }]}>
                  {isVietnamese ? 'Chia sẻ Lịch trình Nhóm' : 'Share Group Itinerary'}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setShareOpen(false)}>
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
              {/* Thẻ tóm tắt trực quan (Travel Pass Card) */}
              <View
                style={[
                  styles.shareCardPreview,
                  { backgroundColor: theme.bg, borderColor: theme.border },
                ]}
              >
                <View style={styles.shareCardBanner}>
                  <View>
                    <Text style={styles.sharePassBadge}>VIVU AI TRAVEL PASS</Text>
                    <Text style={styles.sharePassTitle}>
                      {isVietnamese
                        ? `Hành Trình Đà Nẵng - Hội An (${plan.params.days} Ngày)`
                        : `Da Nang - Hoi An Trip (${plan.params.days} Days)`}
                    </Text>
                  </View>
                  <Ionicons name="airplane" size={24} color="#fff" />
                </View>

                <View style={styles.shareStatsRow}>
                  <View style={styles.shareStatItem}>
                    <Text style={[styles.shareStatLabel, { color: theme.textSub }]}>
                      {isVietnamese ? 'Số người' : 'Travelers'}
                    </Text>
                    <Text style={[styles.shareStatVal, { color: theme.text }]}>
                      {activeSplitPeople} {isVietnamese ? 'khách' : 'guests'}
                    </Text>
                  </View>
                  <View style={styles.shareStatItem}>
                    <Text style={[styles.shareStatLabel, { color: theme.textSub }]}>
                      {isVietnamese ? 'Tổng chi phí' : 'Total cost'}
                    </Text>
                    <Text style={[styles.shareStatVal, { color: theme.emerald }]}>
                      {formatShortMoney(grandTotalCost)}
                    </Text>
                  </View>
                  <View style={styles.shareStatItem}>
                    <Text style={[styles.shareStatLabel, { color: theme.textSub }]}>
                      {isVietnamese ? 'Mỗi người' : 'Per person'}
                    </Text>
                    <Text style={[styles.shareStatVal, { color: theme.amber }]}>
                      ~{formatShortMoney(perPersonCost)}
                    </Text>
                  </View>
                </View>

                {plan.days.map((d) => (
                  <View
                    key={d.day}
                    style={[styles.shareDayBox, { borderTopColor: theme.border }]}
                  >
                    <Text style={[styles.shareDayTitle, { color: theme.primaryLight }]}>
                      📅 {t('itin_day_prefix')} {d.day}:{' '}
                      {d.area === 'danang' ? (isVietnamese ? 'Đà Nẵng' : 'Da Nang') : isVietnamese ? 'Hội An' : 'Hoi An'} ({d.items.length}{' '}
                      {isVietnamese ? 'điểm' : 'stops'})
                    </Text>
                    {d.items.map((it, idx) => (
                      <Text
                        key={it.id}
                        style={[styles.shareItemLine, { color: theme.text }]}
                        numberOfLines={1}
                      >
                        {idx + 1}. <Text style={{ color: theme.textSub }}>{it.time}</Text> •{' '}
                        {it.place?.name}
                      </Text>
                    ))}
                  </View>
                ))}

                <View
                  style={[
                    styles.shareLinkBox,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <Ionicons name="link-outline" size={14} color={theme.accent} />
                  <Text
                    style={{ fontSize: 10, color: theme.accent, flex: 1, fontWeight: '600' }}
                    numberOfLines={1}
                  >
                    {shareUrl || (isVietnamese ? "Chỉ chia sẻ văn bản" : "Text only")}
                  </Text>
                </View>
              </View>

              <Text style={{ color: theme.textMuted, fontSize: 12 }}>{isVietnamese ? 'Ai có liên kết đều xem được ngày, giờ và điểm dừng đã đồng bộ. Liên kết hết hạn sau 7 ngày và có thể thu hồi sớm.' : 'Anyone with the link can view synced dates, times and stops. Links expire after 7 days and can be revoked earlier.'}</Text>
              {/^http:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(shareUrl) && <Text style={{color:theme.secondary,fontSize:12}}>{isVietnamese?'Liên kết nội bộ. Người nhận cần truy cập được cùng mạng Wi-Fi.':'Local link. The recipient needs access to this Wi-Fi network.'}</Text>}
              <TouchableOpacity disabled={sharing || (!shareKey && !!savedItineraryId && syncState !== 'ok')} onPress={changeSharing}>
                <Text style={{ color: theme.primaryLight, fontWeight: '700', padding: 8 }}>{sharing ? '…' : !savedItineraryId ? isVietnamese ? 'Lưu trước khi tạo liên kết' : 'Save to enable links' : shareKey ? isVietnamese ? 'Thu hồi liên kết' : 'Revoke link' : isVietnamese ? 'Tạo liên kết chỉ xem' : 'Create view-only link'}</Text>
              </TouchableOpacity>
              <View style={{ gap: 8 }}>
                <TouchableOpacity
                  style={[styles.shareActionBtn, { backgroundColor: theme.primary }]}
                  onPress={handleCopyShare}
                >
                  <Ionicons name="copy-outline" size={16} color="#fff" />
                  <Text style={styles.shareActionPrimaryText}>
                    {isVietnamese
                      ? 'Sao chép Lịch trình & Link (Gửi Zalo / Messenger)'
                      : 'Copy Itinerary & Link'}
                  </Text>
                </TouchableOpacity>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[
                      styles.shareSecondaryBtn,
                      { backgroundColor: theme.blueLight, borderColor: theme.primaryLight },
                    ]}
                    onPress={handleNativeShare}
                  >
                    <Ionicons name="share-outline" size={15} color={theme.primaryLight} />
                    <Text style={[styles.shareSecondaryText, { color: theme.primaryLight }]}>
                      {isVietnamese ? 'Chia sẻ qua App' : 'Share via App'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.shareSecondaryBtn,
                      { backgroundColor: theme.amberLight, borderColor: theme.amber },
                    ]}
                    onPress={handlePrintPdf}
                  >
                    <Ionicons name="document-text-outline" size={15} color={theme.secondary} />
                    <Text style={[styles.shareSecondaryText, { color: theme.secondary }]}>
                      {isVietnamese ? 'Xuất PDF / In' : 'Export PDF / Print'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  emptyWrap: { alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyIcon: { width: 110, height: 110, borderRadius: 55, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  emptyTitle: { fontSize: 18, fontWeight: '800' },
  emptyDesc: { fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 8 },
  emptyBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 22, paddingVertical: 13, borderRadius: 14, marginTop: 20 },
  emptyBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  budgetBar: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, borderBottomWidth: 1 },
  budgetTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  budgetLabel: { fontSize: 10 },
  budgetValue: { fontSize: 20, fontWeight: '800', marginTop: 1 },
  budgetOf: { fontSize: 14, fontWeight: '600' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10 },
  statusPillText: { fontSize: 11, fontWeight: '800' },
  progressTrack: { height: 6, borderRadius: 3, marginTop: 8, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3 },
  mapContainer: { height: 150, position: 'relative', overflow: 'hidden', borderBottomWidth: 1 },
  mapBg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  mapTop: { position: 'absolute', top: 8, left: 10, right: 10, flexDirection: 'row', justifyContent: 'space-between', zIndex: 10 },
  mapPill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, gap: 4 },
  mapPillText: { fontSize: 9, fontWeight: '600' },
  areaBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  areaBadgeText: { fontSize: 9, color: '#fff', fontWeight: '700' },
  pinWrap: { position: 'absolute', alignItems: 'center' },
  pin: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  pinNum: { fontSize: 10, fontWeight: '800', color: '#fff' },
  pinCallout: { backgroundColor: 'rgba(15,23,42,0.9)', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, marginTop: 2, maxWidth: 90 },
  pinCalloutText: { fontSize: 8, color: '#fff', fontWeight: '600' },
  dirBtn: { position: 'absolute', bottom: 8, right: 10, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, gap: 5, zIndex: 20 },
  dirBtnText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  dayTabsBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1 },
  dayTab: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  dayTabText: { fontSize: 11, fontWeight: '700' },
  timelineScroll: { padding: 14, paddingBottom: 24 },
  toolRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  toolBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 9, borderRadius: 12, borderWidth: 1 },
  toolBtnText: { fontSize: 11, fontWeight: '700' },
  dayEmpty: { alignItems: 'center', padding: 24, borderRadius: 16, borderWidth: 1, gap: 8 },
  dayEmptyText: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  timelineRow: { flexDirection: 'row', marginBottom: 8 },
  indicatorCol: { alignItems: 'center', width: 24, marginRight: 10 },
  numBadge: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  numText: { fontSize: 10, fontWeight: '700' },
  line: { flex: 1, width: 2, marginVertical: 4 },
  card: { flex: 1, borderRadius: 14, padding: 10, borderWidth: 1 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  timeTag: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, gap: 4 },
  timeTagText: { fontSize: 9, fontWeight: '700' },
  miniBtn: { padding: 5, borderRadius: 6 },
  cardMain: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  thumb: { width: 44, height: 44, borderRadius: 8 },
  cardTitle: { fontSize: 12, fontWeight: '700' },
  cardNote: { fontSize: 10, marginTop: 2, lineHeight: 14 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingTop: 6, borderTopWidth: 1 },
  navLink: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  footerBar: { flexDirection: 'row', padding: 12, borderTopWidth: 1, gap: 8 },
  saveBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: 12, gap: 6 },
  saveBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  iconBtn: { width: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '80%' },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  sheetTitle: { fontSize: 15, fontWeight: '800' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, borderWidth: 1 },
  addThumb: { width: 46, height: 46, borderRadius: 10 },
  addName: { fontSize: 12, fontWeight: '700' },
  inspectorCard: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  inspectorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inspectorTitle: {
    fontSize: 12,
    fontWeight: '800',
    flex: 1,
  },
  autoFixBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  autoFixBtnText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
  },
  warningRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    padding: 8,
    borderRadius: 10,
  },
  validScheduleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  validScheduleText: {
    fontSize: 11,
    fontWeight: '700',
    flex: 1,
  },
  farNoticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 34,
    marginBottom: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  farNoticeText: {
    fontSize: 10,
    fontWeight: '700',
    flex: 1,
  },
  inlineConflictBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    marginBottom: 6,
  },
  inlineConflictText: {
    fontSize: 10,
    fontWeight: '700',
    flex: 1,
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  shareBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  shareCardPreview: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  shareCardBanner: {
    backgroundColor: '#1D4ED8',
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sharePassBadge: {
    fontSize: 9,
    fontWeight: '800',
    color: '#93C5FD',
    letterSpacing: 0.8,
  },
  sharePassTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#fff',
    marginTop: 2,
  },
  shareStatsRow: {
    flexDirection: 'row',
    paddingVertical: 10,
    paddingHorizontal: 12,
    justifyContent: 'space-between',
  },
  shareStatItem: {
    flex: 1,
    alignItems: 'center',
  },
  shareStatLabel: {
    fontSize: 9,
    fontWeight: '600',
  },
  shareStatVal: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  shareDayBox: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 4,
  },
  shareDayTitle: {
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 2,
  },
  shareItemLine: {
    fontSize: 11,
    lineHeight: 16,
  },
  shareLinkBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    margin: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  shareActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
  },
  shareActionPrimaryText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
  shareSecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  shareSecondaryText: {
    fontSize: 11,
    fontWeight: '700',
  },
  splitTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
  },
  splitHighlightBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
  },
  splitRowCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  stepperCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    fontSize: 13,
    fontWeight: '600',
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
});
