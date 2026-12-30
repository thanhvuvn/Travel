import { VisitButton } from '../components/PersonalTools';
import React, { useState } from 'react';
import { Image, Linking, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppData } from '../context/AppDataContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlaces } from '../context/PlacesContext';
import { useTheme } from '../context/ThemeContext';
import { Place } from '../types';
import { Alert } from '../utils/dialog';
import { roadDistance } from '../utils/roadDistance';
import { formatDistance, useUserLocation } from '../utils/distance';
import { formatCurrency } from '../utils/format';

interface PlaceDetailScreenProps {
  place: Place;
  onBack: () => void;
  onGoPlanner: () => void;
  onGoItinerary: () => void;
}

export const PlaceDetailScreen: React.FC<PlaceDetailScreenProps> = ({
  place,
  onBack,
  onGoPlanner,
  onGoItinerary,
}) => {
  const { theme } = useTheme();
  const { isVietnamese } = useLanguage();
  const { user, openAuthModal } = useAuth();
  const { isFavorite, toggleFavorite, plan, addPlaceToDay } = useAppData();
  const { reviews, addReview, reportClosed } = usePlaces();
  const [dayPickerOpen, setDayPickerOpen] = useState(false);
  const [myRating, setMyRating] = useState(5);
  const [myComment, setMyComment] = useState('');

  const approvedReviews = reviews.filter((r) => r.place_id === place.id && r.status === 'approved');

  const [sending, setSending] = useState(false);
  const submitError = (e: unknown) => Alert.alert(isVietnamese ? 'Chưa gửi được' : 'Could not submit', e instanceof Error ? e.message : 'Vui lòng thử lại.');
  const handleReportClosed = () => {
    if (!user) {
      Alert.alert(
        isVietnamese ? 'Cần đăng nhập' : 'Sign in required',
        isVietnamese ? 'Đăng nhập để báo cáo thông tin sai.' : 'Please sign in to report inaccurate information.',
        [
          { text: isVietnamese ? 'Để sau' : 'Later', style: 'cancel' },
          { text: isVietnamese ? 'Đăng nhập' : 'Sign In', onPress: () => openAuthModal('login') },
        ]
      );
      return;
    }
    Alert.alert(
      isVietnamese ? 'Báo quán đã đóng cửa' : 'Report closed place',
      isVietnamese
        ? `Bạn xác nhận "${place.name}" đã đóng cửa hoặc ngừng hoạt động?`
        : `Confirm that "${place.name}" is closed or no longer operating?`,
      [
        { text: isVietnamese ? 'Hủy' : 'Cancel', style: 'cancel' },
        {
          text: isVietnamese ? 'Gửi báo cáo' : 'Submit report',
          onPress: async () => {
            setSending(true);
            try {
              await reportClosed(place.id, user.name);
              Alert.alert(isVietnamese ? 'Đã gửi báo cáo' : 'Report submitted', isVietnamese ? 'Admin sẽ kiểm tra thông tin địa điểm.' : 'An admin will review this place.');
            } catch (e) { submitError(e); }
            finally { setSending(false); }
          },
        },
      ]
    );
  };

  const handleSubmitReview = async () => {
    if (!user) {
      Alert.alert(
        isVietnamese ? 'Cần đăng nhập' : 'Sign in required',
        isVietnamese ? 'Đăng nhập để viết đánh giá.' : 'Please sign in to write a review.',
        [
          { text: isVietnamese ? 'Để sau' : 'Later', style: 'cancel' },
          { text: isVietnamese ? 'Đăng nhập' : 'Sign In', onPress: () => openAuthModal('login') },
        ]
      );
      return;
    }
    if (myComment.trim().length < 5) {
      Alert.alert(
        isVietnamese ? 'Nội dung quá ngắn' : 'Review too short',
        isVietnamese ? 'Vui lòng viết ít nhất 5 ký tự.' : 'Please write at least 5 characters.'
      );
      return;
    }
    setSending(true);
    try { await addReview(place.id, user.name, myRating, myComment.trim()); }
    catch (e) { submitError(e); return; }
    finally { setSending(false); }
    setMyComment('');
    setMyRating(5);
    Alert.alert(
      isVietnamese ? 'Cảm ơn bạn!' : 'Thank you!',
      isVietnamese
        ? 'Đánh giá đã được gửi và đang chờ Admin duyệt.'
        : 'Your review has been submitted and is pending Admin approval.'
    );
  };

  const { coords: userCoords } = useUserLocation();
  const fav = isFavorite(place.id);
  const distance = userCoords && roadDistance(userCoords,place);

  const handleFavorite = () => {
    if (!user) {
      Alert.alert(
        isVietnamese ? 'Cần đăng nhập' : 'Sign in required',
        isVietnamese ? 'Đăng nhập để lưu địa điểm yêu thích của bạn.' : 'Please sign in to save favorite places.',
        [
          { text: isVietnamese ? 'Để sau' : 'Later', style: 'cancel' },
          { text: isVietnamese ? 'Đăng nhập' : 'Sign In', onPress: () => openAuthModal('login') },
        ]
      );
      return;
    }
    toggleFavorite(place.id);
  };

  const handleDirections = () => {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`;
    Linking.openURL(url).catch(() =>
      Alert.alert(
        isVietnamese ? 'Thông báo' : 'Notice',
        isVietnamese ? 'Không thể mở bản đồ trên thiết bị này.' : 'Cannot open Maps on this device.'
      )
    );
  };

  const handleAddToPlan = () => {
    if (!plan) {
      addPlaceToDay(0, place);
      Alert.alert(
        isVietnamese ? 'Đã thêm vào lịch trình' : 'Added to itinerary',
        isVietnamese
          ? `Đã tự động tạo lịch trình Ngày 1 và thêm ${place.name}.`
          : `Created a Day 1 itinerary and added ${place.name}.`,
        [
          { text: isVietnamese ? 'Ở lại' : 'Stay here', style: 'cancel' },
          { text: isVietnamese ? 'Xem lịch trình' : 'View Itinerary', onPress: onGoItinerary },
        ]
      );
      return;
    }
    setDayPickerOpen(true);
  };

  const pickDay = (dayIndex: number) => {
    const already = plan?.days[dayIndex].items.some((it) => it.place_id === place.id);
    if (already) {
      Alert.alert(
        isVietnamese ? 'Đã có trong lịch' : 'Already added',
        isVietnamese
          ? `${place.name} đã nằm trong Ngày ${dayIndex + 1}.`
          : `${place.name} is already in Day ${dayIndex + 1}.`
      );
      return;
    }
    addPlaceToDay(dayIndex, place);
    setDayPickerOpen(false);
    Alert.alert(
      isVietnamese ? 'Đã thêm' : 'Added!',
      isVietnamese
        ? `Đã thêm ${place.name} vào Ngày ${dayIndex + 1}.`
        : `Added ${place.name} to Day ${dayIndex + 1}.`,
      [
        { text: isVietnamese ? 'Ở lại' : 'Stay here', style: 'cancel' },
        { text: isVietnamese ? 'Xem lịch trình' : 'View Itinerary', onPress: onGoItinerary },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
        {/* HERO */}
        <View style={styles.hero}>
          <Image source={{ uri: place.image }} style={styles.heroImage} />
          <TouchableOpacity style={[styles.roundBtn, { left: 14 }]} onPress={onBack}>
            <Ionicons name="arrow-back" size={20} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity style={[styles.roundBtn, { right: 14 }]} onPress={handleFavorite}>
            <Ionicons name={fav ? 'heart' : 'heart-outline'} size={20} color={fav ? '#F43F5E' : '#fff'} />
          </TouchableOpacity>
          <View style={[styles.areaTag, { backgroundColor: place.area === 'danang' ? '#2563EB' : '#EA580C' }]}>
            <Text style={styles.areaTagText}>
              {place.area === 'danang' ? (isVietnamese ? 'Đà Nẵng' : 'Da Nang') : isVietnamese ? 'Hội An' : 'Hoi An'}
            </Text>
          </View>
        </View>

        <View style={styles.body}>
          <Text style={[styles.title, { color: theme.text }]}>{place.name}</Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>{place.type}</Text>

          <VisitButton place={place} />
          <View style={styles.ratingRow}>
            {place.review_count > 0 && <Ionicons name="star" size={14} color={theme.amber} />}
            <Text style={[styles.ratingVal, { color: theme.amber }]}>{place.review_count > 0 ? place.rating : isVietnamese ? 'Chưa có đánh giá' : 'No reviews yet'}</Text>
            {place.review_count > 0 && (
              <Text style={[styles.ratingCount, { color: theme.textSub }]}>
                ({place.review_count} {isVietnamese ? 'đánh giá' : 'reviews'})
              </Text>
            )}
          </View>

          {/* INFO CARDS */}
          <View style={styles.infoGrid}>
            <View style={[styles.infoCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Ionicons name="cash-outline" size={18} color={theme.emerald} />
              <Text style={[styles.infoLabel, { color: theme.textSub }]}>{isVietnamese ? 'Giá' : 'Avg. Cost'}</Text>
              <Text style={[styles.infoValue, { color: theme.text }]}>{formatCurrency(place.avg_cost)}</Text>
            </View>
            <View style={[styles.infoCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Ionicons name="time-outline" size={18} color={theme.primaryLight} />
              <Text style={[styles.infoLabel, { color: theme.textSub }]}>{isVietnamese ? 'Giờ mở cửa' : 'Open Hours'}</Text>
              <Text style={[styles.infoValue, { color: theme.text }]}>{place.open_hours}</Text>
            </View>
            <View style={[styles.infoCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Ionicons name="navigate-outline" size={18} color={theme.accent} />
              <Text style={[styles.infoLabel, { color: theme.textSub }]}>{isVietnamese ? 'Đường bộ' : 'By road'}</Text>
              <Text style={[styles.infoValue, { color: theme.text }]}>{!userCoords ? (isVietnamese ? 'Chưa có GPS' : 'No GPS') : distance == null ? (isVietnamese ? 'Chưa có tuyến' : 'No route') : '≈ ' + formatDistance(distance)}</Text>
            </View>
          </View>

          <Text style={[styles.sectionTitle, { color: theme.text }]}>{isVietnamese ? 'Giới thiệu' : 'Overview'}</Text>
          <Text style={[styles.desc, { color: theme.textMuted }]}>{place.description}</Text>

          {/* KHUNG GIỜ VÀNG & THỜI TIẾT LÝ TƯỞNG */}
          {(place.best_time || place.weather_suitability) && (
            <View
              style={[
                styles.timingCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                <Ionicons name="sparkles" size={15} color={theme.secondary} />
                <Text style={[styles.timingTitle, { color: theme.text }]}>
                  {isVietnamese ? 'Mẹo Bản Địa & Khung Giờ Vàng' : 'Local Tips & Golden Hours'}
                </Text>
              </View>

              {place.best_time && (
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginBottom: 6 }}>
                  <Text style={{ fontSize: 13 }}>⏰</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: theme.secondary }}>
                      {isVietnamese ? 'Khung giờ đẹp nhất:' : 'Best time to visit:'}
                    </Text>
                    <Text style={{ fontSize: 11, color: theme.textMuted, lineHeight: 16 }}>
                      {place.best_time}
                    </Text>
                  </View>
                </View>
              )}

              {place.weather_suitability && (
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                  <Text style={{ fontSize: 13 }}>
                    {place.weather_suitability === 'indoor' ? '🏛️' : place.weather_suitability === 'sunny' ? '☀️' : '⛅'}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: theme.primaryLight }}>
                      {isVietnamese ? 'Thời tiết khuyến nghị:' : 'Weather suitability:'}
                    </Text>
                    <Text style={{ fontSize: 11, color: theme.textMuted, lineHeight: 16 }}>
                      {place.weather_suitability === 'indoor'
                        ? isVietnamese
                          ? 'Thích hợp mọi thời tiết, đặc biệt lý tưởng trú mưa hoặc tránh nắng gắt giữa trưa.'
                          : 'Great in any weather — especially ideal for rainy days or escaping midday sun.'
                        : place.weather_suitability === 'sunny'
                        ? isVietnamese
                          ? 'Lý tưởng nhất vào ngày nắng đẹp, tầm nhìn thoáng đãng và thuận tiện ngắm cảnh.'
                          : 'Best enjoyed on clear, sunny days with wide scenic visibility.'
                        : isVietnamese
                        ? 'Thích hợp ghé thăm quanh năm, không ngại mưa nắng.'
                        : 'Suitable year-round regardless of rain or shine.'}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          )}

          <Text style={[styles.sectionTitle, { color: theme.text }]}>{isVietnamese ? 'Vị trí' : 'Location'}</Text>
          <View style={[styles.coordBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="location" size={16} color={theme.rose} />
            <Text style={[styles.coordText, { color: theme.textMuted }]}>
              {place.lat.toFixed(4)}, {place.lng.toFixed(4)}
            </Text>
          </View>

          <View style={styles.tagWrap}>
            {place.tags.map((tag) => (
              <View key={tag} style={[styles.tag, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.tagText, { color: theme.textSub }]}>#{tag}</Text>
              </View>
            ))}
          </View>

          <TouchableOpacity
            style={[styles.reportBtn, { borderColor: theme.border, backgroundColor: theme.surface }]}
            disabled={sending} onPress={handleReportClosed}
            activeOpacity={0.8}
          >
            <Ionicons name="flag-outline" size={15} color={theme.rose} />
            <Text style={{ fontSize: 12, fontWeight: '700', color: theme.rose }}>
              {isVietnamese ? 'Báo quán đã đóng cửa / thông tin sai' : 'Report place closed / wrong info'}
            </Text>
          </TouchableOpacity>

          {/* ĐÁNH GIÁ */}
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            {isVietnamese ? `Đánh giá (${approvedReviews.length})` : `Reviews (${approvedReviews.length})`}
          </Text>
          {approvedReviews.length === 0 ? (
            <Text style={{ fontSize: 12, color: theme.textMuted }}>
              {isVietnamese ? 'Chưa có đánh giá nào. Hãy là người đầu tiên!' : 'No reviews yet. Be the first to share!'}
            </Text>
          ) : (
            approvedReviews.map((r) => (
              <View key={r.id} style={[styles.reviewCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.reviewHead}>
                  <Text style={[styles.reviewName, { color: theme.text }]}>{r.user_name}</Text>
                  <Text style={{ fontSize: 10, color: theme.textSub }}>{r.created_at}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 2, marginVertical: 3 }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Ionicons key={n} name={n <= r.rating ? 'star' : 'star-outline'} size={12} color={theme.amber} />
                  ))}
                </View>
                <Text style={{ fontSize: 12, color: theme.textMuted, lineHeight: 18 }}>{r.content}</Text>
              </View>
            ))
          )}

          <View style={[styles.writeBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.reviewName, { color: theme.text }]}>
              {isVietnamese ? 'Viết đánh giá của bạn' : 'Write a review'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 6, marginVertical: 8 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <TouchableOpacity key={n} onPress={() => setMyRating(n)} hitSlop={6}>
                  <Ionicons name={n <= myRating ? 'star' : 'star-outline'} size={26} color={theme.amber} />
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={[styles.reviewInput, { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }]}
              placeholder={isVietnamese ? 'Chia sẻ trải nghiệm của bạn...' : 'Share your experience...'}
              placeholderTextColor={theme.textSub}
              editable={!sending} value={myComment}
              onChangeText={setMyComment}
              multiline
            />
            <TouchableOpacity style={[styles.reviewSubmit, { backgroundColor: theme.primary }]} disabled={sending} onPress={handleSubmitReview}>
              <Ionicons name="send" size={14} color="#fff" />
              <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>
                {isVietnamese ? 'Gửi đánh giá' : 'Submit Review'}
              </Text>
            </TouchableOpacity>
            <Text style={{ fontSize: 10, color: theme.textSub, marginTop: 6 }}>
              {isVietnamese ? 'Đánh giá sẽ hiển thị sau khi Admin duyệt.' : 'Reviews appear after Admin approval.'}
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* ACTION BAR */}
      <View style={[styles.actionBar, { backgroundColor: theme.navBg, borderTopColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.sideBtn, { backgroundColor: fav ? theme.roseLight : theme.surface, borderColor: fav ? theme.rose : theme.border }]}
          onPress={handleFavorite}
        >
          <Ionicons name={fav ? 'heart' : 'heart-outline'} size={20} color={fav ? theme.rose : theme.text} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.sideBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={handleDirections}
        >
          <Ionicons name="navigate" size={20} color={theme.accent} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.mainBtn, { backgroundColor: theme.primary }]}
          onPress={handleAddToPlan}
          activeOpacity={0.85}
        >
          <Ionicons name="add-circle-outline" size={18} color="#fff" />
          <Text style={styles.mainBtnText}>
            {isVietnamese ? 'Thêm vào lịch trình' : 'Add to Itinerary'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* DAY PICKER */}
      <Modal visible={dayPickerOpen} transparent animationType="fade" onRequestClose={() => setDayPickerOpen(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setDayPickerOpen(false)}>
          <View style={[styles.sheet, { backgroundColor: theme.surface }]}>
            <Text style={[styles.sheetTitle, { color: theme.text }]}>
              {isVietnamese ? 'Thêm vào ngày nào?' : 'Add to which day?'}
            </Text>
            {plan?.days.map((d, i) => (
              <TouchableOpacity
                key={d.day}
                style={[styles.dayOption, { backgroundColor: theme.bg, borderColor: theme.border }]}
                onPress={() => pickDay(i)}
              >
                <Text style={[styles.dayOptionText, { color: theme.text }]}>
                  {isVietnamese ? 'Ngày' : 'Day'} {d.day} (
                  {d.area === 'danang' ? (isVietnamese ? 'Đà Nẵng' : 'Da Nang') : isVietnamese ? 'Hội An' : 'Hoi An'})
                </Text>
                <Text style={[styles.dayOptionSub, { color: theme.textSub }]}>
                  {d.items.length} {isVietnamese ? 'điểm' : 'stops'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  hero: { height: 260, position: 'relative' },
  heroImage: { width: '100%', height: '100%' },
  roundBtn: {
    position: 'absolute',
    top: 14,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  areaTag: { position: 'absolute', bottom: 14, left: 14, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  areaTagText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  body: { padding: 18 },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 13, marginTop: 3 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
  ratingVal: { fontSize: 14, fontWeight: '800' },
  ratingCount: { fontSize: 12 },
  infoGrid: { flexDirection: 'row', gap: 8, marginTop: 16 },
  infoCard: { flex: 1, padding: 10, borderRadius: 14, borderWidth: 1, alignItems: 'center', gap: 3 },
  infoLabel: { fontSize: 10 },
  infoValue: { fontSize: 11, fontWeight: '700', textAlign: 'center' },
  sectionTitle: { fontSize: 14, fontWeight: '800', marginTop: 20, marginBottom: 6 },
  desc: { fontSize: 13, lineHeight: 20 },
  timingCard: { padding: 12, borderRadius: 14, borderWidth: 1, marginTop: 12 },
  timingTitle: { fontSize: 12, fontWeight: '700' },
  coordBox: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, borderWidth: 1 },
  coordText: { fontSize: 12, fontFamily: 'monospace' },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 16 },
  tag: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, borderWidth: 1 },
  tagText: { fontSize: 11 },
  reportBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 11, borderRadius: 12, borderWidth: 1, marginTop: 16 },
  reviewCard: { padding: 12, borderRadius: 14, borderWidth: 1, marginBottom: 8 },
  reviewHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reviewName: { fontSize: 12, fontWeight: '800' },
  writeBox: { padding: 14, borderRadius: 14, borderWidth: 1, marginTop: 8 },
  reviewInput: { borderWidth: 1, borderRadius: 10, padding: 10, minHeight: 70, fontSize: 12, textAlignVertical: 'top' },
  reviewSubmit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 12, marginTop: 10 },
  actionBar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, padding: 12, borderTopWidth: 1 },
  sideBtn: { width: 48, height: 48, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  mainBtn: { flex: 1, height: 48, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  mainBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 },
  sheet: { borderRadius: 20, padding: 16, gap: 8 },
  sheetTitle: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
  dayOption: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderRadius: 12, borderWidth: 1 },
  dayOptionText: { fontSize: 13, fontWeight: '700' },
  dayOptionSub: { fontSize: 11 },
});
