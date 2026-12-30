import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlaces } from '../context/PlacesContext';
import { useTheme } from '../context/ThemeContext';
import { Area, Category } from '../types';
import { Alert } from '../utils/dialog';
import { useUserLocation } from '../utils/distance';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export const SuggestPlaceModal: React.FC<Props> = ({ visible, onClose }) => {
  const { theme } = useTheme();
  const { isVietnamese } = useLanguage();
  const { user } = useAuth();
  const { addSuggestion } = usePlaces();
  const { isLiveGps, refreshLocation } = useUserLocation();

  const categories: { key: Category; label: string }[] = [
    { key: 'food', label: isVietnamese ? '🍜 Ẩm thực' : '🍜 Food' },
    { key: 'beach', label: isVietnamese ? '🏖️ Bãi biển' : '🏖️ Beach' },
    { key: 'checkin', label: '📸 Check-in' },
    { key: 'culture', label: isVietnamese ? '🏮 Văn hóa' : '🏮 Culture' },
    { key: 'cafe', label: isVietnamese ? '☕ Cà phê' : '☕ Cafe' },
  ];

  const [name, setName] = useState('');
  const [area, setArea] = useState<Area>('danang');
  const [category, setCategory] = useState<Category>('food');
  const [note, setNote] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [pickingPhoto, setPickingPhoto] = useState(false);
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [error, setError] = useState('');



  const pickPhoto = async (useCamera: boolean) => {
    setError('');
    setPickingPhoto(true);
    try {
      if (Platform.OS !== 'web') {
        const perm = useCamera
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          setError(
            isVietnamese
              ? useCamera
                ? 'Vui lòng cấp quyền Camera để chụp ảnh thật của quán.'
                : 'Vui lòng cấp quyền Thư viện ảnh để chọn ảnh thật của quán.'
              : useCamera
              ? 'Please grant Camera permission to take a real photo.'
              : 'Please grant Photo Library permission to pick a real photo.'
          );
          return;
        }
      }

      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.4,
        base64: true,
      };

      const result = useCamera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);

      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      if (asset.base64) {
        const mime = asset.mimeType && asset.mimeType.startsWith('image/') ? asset.mimeType : 'image/jpeg';
        setImage(`data:${mime};base64,${asset.base64}`);
      } else if (asset.uri?.startsWith('data:image/')) {
        setImage(asset.uri);
      } else {
        setError(
          isVietnamese
            ? 'Không thể đọc dữ liệu ảnh. Vui lòng chọn ảnh khác.'
            : 'Could not read image data. Please pick another photo.'
        );
      }
    } catch {
      setError(
        isVietnamese
          ? 'Không thể mở máy ảnh hoặc thư viện ảnh trên thiết bị này.'
          : 'Unable to open camera or photo library on this device.'
      );
    } finally {
      setPickingPhoto(false);
    }
  };

  const fillCurrentGps = async () => {
    const coords = await refreshLocation();
    if (!coords) return Alert.alert(isVietnamese ? 'Hãy bật vị trí chính xác rồi thử lại.' : 'Enable precise location and retry.');
    setLat(coords.lat.toFixed(5));
    setLng(coords.lng.toFixed(5));
  };

  const [sending, setSending] = useState(false);
  const submit = async () => {
    if (!user) return;
    if (name.trim().length < 3) {
      setError(
        isVietnamese
          ? 'Vui lòng nhập tên địa điểm (ít nhất 3 ký tự).'
          : 'Please enter a place name (at least 3 characters).'
      );
      return;
    }
    if (!image) {
      setError(
        isVietnamese
          ? 'Vui lòng chụp hoặc chọn ít nhất 1 ảnh thật của địa điểm để Admin xác minh.'
          : 'Please take or choose at least 1 real photo of this place for Admin verification.'
      );
      return;
    }
    const la = lat.trim() ? parseFloat(lat) : null;
    const ln = lng.trim() ? parseFloat(lng) : null;
    if ((la === null) !== (ln === null) || (la !== null && (!Number.isFinite(la) || Math.abs(la) > 90)) || (ln !== null && (!Number.isFinite(ln) || Math.abs(ln) > 180))) {
      setError(
        isVietnamese
          ? 'Tọa độ không hợp lệ. Có thể để trống nếu bạn không biết.'
          : 'Invalid coordinates. You can leave them blank if unsure.'
      );
      return;
    }
    setSending(true);
    try { await addSuggestion(user.name, {
      name: name.trim(),
      area,
      category,
      note: note.trim(),
      image,
      lat: la,
      lng: ln,
    }); } catch (e) { setError(e instanceof Error ? e.message : "Không thể gửi."); return; }
    finally { setSending(false); }
    onClose();
    Alert.alert(
      isVietnamese ? 'Cảm ơn bạn!' : 'Thank you!',
      isVietnamese
        ? 'Admin đã nhận đề xuất. Địa điểm sẽ hiển thị sau khi được duyệt và mở công khai.'
        : 'Your suggestion will appear after review and publication.'
    );
  };

  const input = [styles.input, { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.sheet, { backgroundColor: theme.surface }]}>
          <View style={[styles.header, { borderBottomColor: theme.border }]}>
            <Text style={[styles.title, { color: theme.text }]}>
              {isVietnamese ? 'Đề xuất địa điểm mới' : 'Suggest a New Place'}
            </Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
            <Text style={{ fontSize: 12, color: theme.textMuted, lineHeight: 18 }}>
              {isVietnamese
                ? 'Bạn biết một nơi hay ở Đà Nẵng - Hội An mà chưa có trong app? Gửi cho Admin xem xét nhé.'
                : 'Know a great spot in Da Nang - Hoi An missing from the app? Send it for Admin review.'}
            </Text>

            <View>
              <Text style={[styles.label, { color: theme.textMuted }]}>
                {isVietnamese ? 'Tên địa điểm (*)' : 'Place name (*)'}
              </Text>
              <TextInput style={input} value={name} onChangeText={setName} placeholder={isVietnamese ? 'VD: Bánh xèo Bà Dưỡng' : 'e.g. Ba Duong Crispy Pancakes'} placeholderTextColor={theme.textSub} />
            </View>

            <View>
              <Text style={[styles.label, { color: theme.textMuted }]}>
                {isVietnamese ? 'Khu vực' : 'Area'}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {([
                  { k: 'danang', l: isVietnamese ? 'Đà Nẵng' : 'Da Nang' },
                  { k: 'hoian', l: isVietnamese ? 'Hội An' : 'Hoi An' },
                ] as { k: Area; l: string }[]).map((a) => (
                  <TouchableOpacity
                    key={a.k}
                    style={[styles.chip, { backgroundColor: theme.bg, borderColor: theme.border }, area === a.k && { backgroundColor: theme.primary, borderColor: theme.primary }]}
                    onPress={() => setArea(a.k)}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: area === a.k ? '#fff' : theme.textMuted }}>{a.l}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View>
              <Text style={[styles.label, { color: theme.textMuted }]}>
                {isVietnamese ? 'Loại địa điểm' : 'Category'}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {categories.map((c) => (
                  <TouchableOpacity
                    key={c.key}
                    style={[styles.chip, { backgroundColor: theme.bg, borderColor: theme.border }, category === c.key && { backgroundColor: theme.primary, borderColor: theme.primary }]}
                    onPress={() => setCategory(c.key)}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '600', color: category === c.key ? '#fff' : theme.textMuted }}>{c.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View>
              <Text style={[styles.label, { color: theme.textMuted }]}>
                {isVietnamese ? 'Ảnh thật của địa điểm (*)' : 'Real photo of the place (*)'}
              </Text>
              {image ? (
                <View style={[styles.photoPreviewWrap, { borderColor: theme.border, backgroundColor: theme.bg }]}>
                  <Image source={{ uri: image }} style={styles.photoPreview} resizeMode="cover" />
                  <TouchableOpacity
                    style={[styles.removePhotoBtn, { backgroundColor: 'rgba(15,23,42,0.75)' }]}
                    onPress={() => setImage(null)}
                  >
                    <Ionicons name="close" size={16} color="#fff" />
                  </TouchableOpacity>
                  <View style={[styles.verifiedBadge, { backgroundColor: 'rgba(16,185,129,0.92)' }]}>
                    <Ionicons name="checkmark-circle" size={12} color="#fff" />
                    <Text style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>
                      {isVietnamese ? 'Đã đính kèm ảnh thật' : 'Real photo attached'}
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {Platform.OS !== 'web' && (
                    <TouchableOpacity
                      style={[styles.photoActionBtn, { backgroundColor: theme.blueLight, borderColor: theme.primaryLight }]}
                      onPress={() => void pickPhoto(true)}
                      disabled={pickingPhoto}
                    >
                      {pickingPhoto ? (
                        <ActivityIndicator size="small" color={theme.primary} />
                      ) : (
                        <Ionicons name="camera" size={18} color={theme.primary} />
                      )}
                      <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '700' }}>
                        {isVietnamese ? 'Chụp ảnh' : 'Take Photo'}
                      </Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[styles.photoActionBtn, { backgroundColor: theme.bg, borderColor: theme.border }]}
                    onPress={() => void pickPhoto(false)}
                    disabled={pickingPhoto}
                  >
                    {pickingPhoto ? (
                      <ActivityIndicator size="small" color={theme.primary} />
                    ) : (
                      <Ionicons name="images" size={18} color={theme.primaryLight} />
                    )}
                    <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>
                      {isVietnamese ? 'Chọn từ thư viện' : 'Pick from Gallery'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
              <Text style={{ fontSize: 10, color: theme.textSub, marginTop: 4 }}>
                {isVietnamese
                  ? 'Bắt buộc đính kèm ảnh thật để tránh quán ảo và giúp Admin duyệt nhanh hơn.'
                  : 'A real photo is required to prevent fake listings and speed up Admin review.'}
              </Text>
            </View>

            <View>
              <Text style={[styles.label, { color: theme.textMuted }]}>
                {isVietnamese ? 'Ghi chú (địa chỉ, món nổi bật...)' : 'Notes (address, highlights...)'}
              </Text>
              <TextInput style={[...input, { height: 80, textAlignVertical: 'top', paddingTop: 10 }]} value={note} onChangeText={setNote} multiline placeholder={isVietnamese ? 'Mô tả ngắn về địa điểm' : 'Short description of this place'} placeholderTextColor={theme.textSub} />
            </View>

            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[styles.label, { color: theme.textMuted, marginBottom: 0 }]}>
                  {isVietnamese ? 'Tọa độ GPS (tùy chọn)' : 'GPS Coordinates (optional)'}
                </Text>
                <TouchableOpacity
                  style={[styles.gpsBtn, { backgroundColor: theme.blueLight }]}
                  onPress={fillCurrentGps}
                >
                  <Ionicons name="locate" size={13} color={theme.primary} />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: theme.primary }}>
                    {isVietnamese
                      ? isLiveGps
                        ? 'Lấy GPS hiện tại'
                        : 'Điền tọa độ nhanh'
                      : isLiveGps
                      ? 'Use current GPS'
                      : 'Quick fill coords'}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <TextInput style={input} value={lat} onChangeText={setLat} keyboardType="numeric" placeholder="16.0583" placeholderTextColor={theme.textSub} />
                </View>
                <View style={{ flex: 1 }}>
                  <TextInput style={input} value={lng} onChangeText={setLng} keyboardType="numeric" placeholder="108.2161" placeholderTextColor={theme.textSub} />
                </View>
              </View>
            </View>

            {error ? (
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: theme.roseLight, padding: 10, borderRadius: 10 }}>
                <Ionicons name="alert-circle" size={15} color={theme.rose} />
                <Text style={{ color: theme.rose, fontSize: 12, fontWeight: '600', flex: 1 }}>{error}</Text>
              </View>
            ) : null}

            <TouchableOpacity style={[styles.submit, { backgroundColor: theme.primary }]} disabled={sending || pickingPhoto} onPress={submit} activeOpacity={0.85}>
              <Ionicons name="paper-plane" size={16} color="#fff" />
              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>
                {isVietnamese ? 'Gửi đề xuất' : 'Submit Suggestion'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '90%' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  title: { fontSize: 16, fontWeight: '800' },
  label: { fontSize: 11, fontWeight: '600', marginBottom: 5 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 42, fontSize: 13 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, borderWidth: 1 },
  photoActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  photoPreviewWrap: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
  },
  photoPreview: { width: '100%', height: 155 },
  removePhotoBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  submit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: 14, marginTop: 4 },
});
