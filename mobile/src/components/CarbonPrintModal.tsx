import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLanguage } from '../context/LanguageContext';
import { ItineraryDay } from '../types';
import { formatCurrency } from '../utils/format';

export interface CarbonPrintModalProps {
  visible: boolean;
  day: ItineraryDay;
  dayCost: number;
  grandTotalCost: number;
  splitPeople: number;
  perPersonCost: number;
  onAddPlace: () => void;
  onClose: () => void;
}

const PALETTE = {
  cobaltBlue: '#224eff',
  carbonBody: '#10101deb',
  slotBezel: '#353549',
  inkCharcoal: '#27251d',
  paperWhite: '#fcfaf5',
  paperEdge: '#e6dfd1',
  glassHighlight: '#ffffff0a',
  shadowDeep: '#0000001a',
} as const;

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const TIMINGS = {
  keySink: 200,
  keyReturn: 240,
  feedReceipt: 540,
  printLine: 320,
} as const;

export const CarbonPrintModal: React.FC<CarbonPrintModalProps> = ({
  visible,
  day,
  dayCost,
  grandTotalCost,
  splitPeople,
  perPersonCost,
  onAddPlace,
  onClose,
}) => {
  const { isVietnamese } = useLanguage();
  const { width: windowWidth } = useWindowDimensions();

  const isCompact = windowWidth <= 400;
  const stageWidth = Math.min(600, windowWidth - 24);

  const [printed, setPrinted] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => Platform.OS === 'web' && typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const [focusedId, setFocusedId] = useState<string | null>(null);

  const [keyPressAnim] = React.useState(() => new Animated.Value(0));
  const [feedAnim] = React.useState(() => new Animated.Value(0));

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
    if (visible) {
      keyPressAnim.setValue(0);
      feedAnim.setValue(0);
    }
  }, [visible, keyPressAnim, feedAnim]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !visible || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onClose]);

  const triggerPrint = () => {
    if (reducedMotion) {
      setPrinted(true);
      feedAnim.setValue(1);
      return;
    }

    setPrinted(true);
    feedAnim.setValue(0);

    Animated.sequence([
      Animated.timing(keyPressAnim, {
        toValue: 1,
        duration: TIMINGS.keySink,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.parallel([
        Animated.timing(keyPressAnim, {
          toValue: 0,
          duration: TIMINGS.keyReturn,
          easing: Easing.out(Easing.back(1.4)),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(feedAnim, {
          toValue: 1,
          duration: TIMINGS.feedReceipt,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    ]).start();
  };

  const keySinkY = keyPressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 6],
  });
  const receiptSlideY = feedAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-28, 0],
  });

  const perforationCount = isCompact ? 16 : 24;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <ScrollView
          contentContainerStyle={styles.scrollCenter}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View
            accessibilityViewIsModal
            accessibilityLabel={
              isVietnamese
                ? 'Máy in phiếu dự trù chi phí Carbon Print'
                : 'Carbon Print itemized trip receipt'
            }
            style={[
              styles.machineHousing,
              {
                width: stageWidth,
                minHeight: isCompact ? 340 : 400,
              },
            ]}
          >
            {/* Top Carbon Chassis Header */}
            <View style={styles.chassisHeader}>
              <View style={styles.chassisBrand}>
                <View style={styles.ledDot} />
                <Text style={styles.chassisTitle}>CARBON PRINT • VIVU AI</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isVietnamese ? 'Đóng' : 'Close'}
                onPress={onClose}
                onFocus={() => setFocusedId('cp-close')}
                onBlur={() => setFocusedId(null)}
                style={({ pressed }) => [
                  styles.closeBtn,
                  pressed && { opacity: 0.75 },
                  focusedId === 'cp-close' && styles.focusRing,
                ]}
              >
                <Ionicons name="close" size={18} color="#CBD5E1" />
              </Pressable>
            </View>

            {/* Mechanical Key Deck */}
            <View style={styles.keyDeck}>
              <View style={styles.keySlot}>
                <Animated.View style={{ transform: [{ translateY: keySinkY }] }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      isVietnamese
                        ? `Nhấn phím cơ để in phiếu chi phí Ngày ${day.day}`
                        : `Press mechanical key to print Day ${day.day} receipt`
                    }
                    onPress={triggerPrint}
                    onFocus={() => setFocusedId('cp-key')}
                    onBlur={() => setFocusedId(null)}
                    style={({ pressed }) => [
                      styles.mechKeyCap,
                      pressed && { transform: [{ translateY: 3 }] },
                      focusedId === 'cp-key' && styles.focusRing,
                    ]}
                  >
                    <Ionicons name="print" size={16} color="#FFFFFF" />
                    <Text style={styles.mechKeyText}>
                      {printed
                        ? isVietnamese
                          ? `In lại phiếu Ngày ${day.day}`
                          : `Reprint Day ${day.day}`
                        : isVietnamese
                        ? `Nhấn in phiếu Ngày ${day.day}`
                        : `Print Day ${day.day} Receipt`}
                    </Text>
                  </Pressable>
                </Animated.View>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isVietnamese ? 'Thêm điểm vào ngày này' : 'Add stop to this day'}
                onPress={() => {
                  onClose();
                  onAddPlace();
                }}
                onFocus={() => setFocusedId('cp-add')}
                onBlur={() => setFocusedId(null)}
                style={({ pressed }) => [
                  styles.addStopKey,
                  pressed && { opacity: 0.82 },
                  focusedId === 'cp-add' && styles.focusRing,
                ]}
              >
                <Ionicons name="add-circle" size={15} color="#93C5FD" />
                <Text style={styles.addStopKeyText}>
                  {isVietnamese ? 'Thêm điểm' : 'Add Stop'}
                </Text>
              </Pressable>
            </View>

            {/* Printer Paper Feed Slot */}
            <View style={styles.feedSlotLine} />

            {!printed ? (
              <View style={styles.emptySlotHint}>
                <Ionicons name="receipt-outline" size={28} color="#64748B" />
                <Text style={styles.emptySlotText}>
                  {isVietnamese
                    ? `Nhấn phím "${`Nhấn in phiếu Ngày ${day.day}`}" ở trên để xuất hóa đơn chi tiết từng điểm dừng.`
                    : `Press "Print Day ${day.day} Receipt" above to feed your itemized paper receipt.`}
                </Text>
              </View>
            ) : (
              <Animated.View
                style={[
                  styles.receiptPaper,
                  {
                    opacity: feedAnim,
                    transform: [{ translateY: receiptSlideY }],
                  },
                ]}
              >
                <View style={styles.receiptHead}>
                  <Text style={styles.receiptBrand}>VIVU AI • ĐÀ NẴNG – HỘI AN</Text>
                  <Text style={styles.receiptMeta}>
                    {isVietnamese ? `NGÀY ${day.day}` : `DAY ${day.day}`} •{' '}
                    {day.area === 'danang'
                      ? isVietnamese
                        ? 'ĐÀ NẴNG'
                        : 'DA NANG'
                      : isVietnamese
                      ? 'HỘI AN'
                      : 'HOI AN'}{' '}
                    • {day.items.length} {isVietnamese ? 'ĐIỂM' : 'STOPS'}
                  </Text>
                </View>

                <View style={styles.dashedDivider} />

                {/* Itemized Stops */}
                <View style={styles.itemsList}>
                  {day.items.length === 0 ? (
                    <Text style={styles.itemMuted}>
                      {isVietnamese ? 'Chưa có địa điểm trong ngày này.' : 'No stops in this day yet.'}
                    </Text>
                  ) : (
                    day.items.map((it, idx) => (
                      <View key={it.id} style={styles.receiptRow}>
                        <Text style={styles.itemName} numberOfLines={1}>
                          {idx + 1}. [{it.time}] {it.place?.name ?? it.place_id}
                        </Text>
                        <Text style={styles.itemCost}>{formatCurrency(it.est_cost)}</Text>
                      </View>
                    ))
                  )}
                </View>

                <View style={styles.dashedDivider} />

                {/* Totals */}
                <View style={styles.totalsBlock}>
                  <View style={styles.receiptRow}>
                    <Text style={styles.totalLabel}>
                      {isVietnamese ? `Tổng Ngày ${day.day}:` : `Day ${day.day} Subtotal:`}
                    </Text>
                    <Text style={styles.totalVal}>{formatCurrency(dayCost)}</Text>
                  </View>
                  <View style={styles.receiptRow}>
                    <Text style={styles.totalLabel}>
                      {isVietnamese ? 'Tổng cả chuyến:' : 'Trip Grand Total:'}
                    </Text>
                    <Text style={styles.totalVal}>{formatCurrency(grandTotalCost)}</Text>
                  </View>
                  <View style={styles.receiptRow}>
                    <Text style={[styles.totalLabel, { color: PALETTE.cobaltBlue, fontWeight: '800' }]}>
                      {isVietnamese
                        ? `Chia đều (${splitPeople} người):`
                        : `Split (${splitPeople} people):`}
                    </Text>
                    <Text style={[styles.totalVal, { color: PALETTE.cobaltBlue, fontWeight: '900' }]}>
                      {formatCurrency(perPersonCost)}/ng
                    </Text>
                  </View>
                </View>

                {/* Perforated Bottom Edge */}
                <View style={styles.perforationRow} pointerEvents="none">
                  {Array.from({ length: perforationCount }).map((_, idx) => (
                    <View key={idx} style={styles.perfTooth} />
                  ))}
                </View>
              </Animated.View>
            )}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 12, 24, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  scrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  machineHousing: {
    backgroundColor: PALETTE.carbonBody,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: PALETTE.slotBezel,
    padding: 16,
    gap: 12,
    ...Platform.select({
      web: {
        backdropFilter: 'blur(18px)',
        boxShadow: '0 22px 48px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255,255,255,0.08)',
      } as unknown as ViewStyle,
      default: {
        elevation: 14,
        shadowColor: '#000',
        shadowOpacity: 0.42,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 10 },
      },
    }),
  },
  chassisHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chassisBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ledDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: PALETTE.cobaltBlue,
  },
  chassisTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#E2E8F0',
    letterSpacing: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: PALETTE.slotBezel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyDeck: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  keySlot: {
    flex: 1,
    minWidth: 185,
    backgroundColor: '#070812',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: PALETTE.slotBezel,
    padding: 4,
    paddingBottom: 8,
  },
  mechKeyCap: {
    backgroundColor: PALETTE.cobaltBlue,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.35)',
  },
  mechKeyText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  addStopKey: {
    backgroundColor: PALETTE.slotBezel,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(147, 197, 253, 0.25)',
  },
  addStopKeyText: {
    color: '#E0EAFF',
    fontSize: 12,
    fontWeight: '700',
  },
  feedSlotLine: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#06070F',
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.slotBezel,
  },
  emptySlotHint: {
    minHeight: 160,
    backgroundColor: PALETTE.glassHighlight,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: PALETTE.slotBezel,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 8,
  },
  emptySlotText: {
    color: '#94A3B8',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  receiptPaper: {
    backgroundColor: PALETTE.paperWhite,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderWidth: 1,
    borderColor: PALETTE.paperEdge,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 6,
    gap: 10,
  },
  receiptHead: {
    alignItems: 'center',
    gap: 2,
  },
  receiptBrand: {
    fontSize: 12,
    fontWeight: '900',
    color: PALETTE.inkCharcoal,
    letterSpacing: 0.8,
  },
  receiptMeta: {
    fontSize: 10,
    fontWeight: '700',
    color: '#6B6659',
  },
  dashedDivider: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: '#C9C1B0',
  },
  itemsList: {
    gap: 6,
  },
  itemMuted: {
    fontSize: 11.5,
    color: '#6B6659',
    textAlign: 'center',
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  itemName: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: PALETTE.inkCharcoal,
  },
  itemCost: {
    fontSize: 11.5,
    fontWeight: '700',
    color: PALETTE.inkCharcoal,
  },
  totalsBlock: {
    gap: 5,
  },
  totalLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#524E44',
  },
  totalVal: {
    fontSize: 12,
    fontWeight: '800',
    color: PALETTE.inkCharcoal,
  },
  perforationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
    marginHorizontal: -10,
    overflow: 'hidden',
  },
  perfTooth: {
    width: 10,
    height: 6,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    backgroundColor: PALETTE.carbonBody,
  },
  focusRing: {
    outlineStyle: 'solid',
    outlineWidth: 2,
    outlineColor: PALETTE.cobaltBlue,
  } as unknown as ViewStyle,
});
