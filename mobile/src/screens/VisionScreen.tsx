import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppData } from '../context/AppDataContext';
import { useLanguage } from '../context/LanguageContext';
import { usePlaces } from '../context/PlacesContext';
import { useTheme } from '../context/ThemeContext';
import { FadeInView, LaserSweep, PulseView, ScalePress } from '../components/AnimatedUI';
import { MOCK_SPECIALTIES, VisionSampleKey } from '../data/mockSpecialties';
import { Alert } from '../utils/dialog';
import * as ImagePicker from 'expo-image-picker';
import { analyzeVision, VisionAnalysisResponse } from '../services/aiApi';
import { roadDistance } from '../utils/roadDistance';
import { formatDistance, useUserLocation } from '../utils/distance';
import { formatCurrency } from '../utils/format';

interface VisionScreenProps {
  onAddToItinerary?: () => void;
  onGoPlanner?: () => void;
}

export const VisionScreen: React.FC<VisionScreenProps> = ({ onAddToItinerary, onGoPlanner }) => {
  const { theme } = useTheme();
  const { isVietnamese, t } = useLanguage();
  const { places } = usePlaces();
  const { coords: userCoords } = useUserLocation();
  const {
    plan,
    addPlaceToDay,
    sim,
    setSim,
    activeVisionSample,
    setActiveVisionSample,
  } = useAppData();
  const [isScanning, setIsScanning] = useState(false);
  const [customImageUri, setCustomImageUri] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<VisionAnalysisResponse | null>(null);



  const sampleImages: Record<
    VisionSampleKey,
    {
      url: string;
      title: string;
      emoji: string;
      shortLabel: string;
      category: string;
      confidence: number;
      desc: string;
      howToEat?: string;
      placeId: string;
      matchedPlace: {
        name: string;
        address: string;
        cost: string;
      };
    }
  > = {
    miquang: {
      url: 'https://raw.githubusercontent.com/thanhvuvn/Travel/main/backend/public/images/dn01.jpg',
      title: isVietnamese ? MOCK_SPECIALTIES[0].name : MOCK_SPECIALTIES[0].nameEn,
      emoji: '🍜',
      shortLabel: isVietnamese ? 'Mì Quảng' : 'Mi Quang',
      category: isVietnamese ? 'Đặc sản ẩm thực Đà Nẵng' : 'Da Nang Culinary Specialty',
      confidence: 97,
      desc: isVietnamese ? MOCK_SPECIALTIES[0].story : MOCK_SPECIALTIES[0].storyEn,
      howToEat: isVietnamese ? MOCK_SPECIALTIES[0].howToEat : MOCK_SPECIALTIES[0].howToEatEn,
      placeId: 'dn01',
      matchedPlace: {
        name: 'Mì Quảng Bà Mua',
        address: '19 Trần Bình Trọng, Hải Châu, Đà Nẵng',
        cost: '45.000đ - 65.000đ',
      },
    },
    caolau: {
      url: 'https://raw.githubusercontent.com/thanhvuvn/Travel/main/backend/public/images/ha02.jpg',
      title: isVietnamese ? MOCK_SPECIALTIES[1].name : MOCK_SPECIALTIES[1].nameEn,
      emoji: '🥢',
      shortLabel: isVietnamese ? 'Cao Lầu' : 'Cao Lau',
      category: isVietnamese ? 'Đặc sản ẩm thực Hội An' : 'Hoi An Culinary Specialty',
      confidence: 96,
      desc: isVietnamese ? MOCK_SPECIALTIES[1].story : MOCK_SPECIALTIES[1].storyEn,
      howToEat: isVietnamese ? MOCK_SPECIALTIES[1].howToEat : MOCK_SPECIALTIES[1].howToEatEn,
      placeId: 'ha02',
      matchedPlace: {
        name: 'Cao Lầu Thanh Hội An',
        address: '26 Thái Phiên, Minh An, Hội An',
        cost: '40.000đ - 55.000đ',
      },
    },
    banhtrangthitheo: {
      url: 'https://raw.githubusercontent.com/thanhvuvn/Travel/main/backend/public/images/dn05.jpg',
      title: isVietnamese ? MOCK_SPECIALTIES[2].name : MOCK_SPECIALTIES[2].nameEn,
      emoji: '🌯',
      shortLabel: isVietnamese ? 'Bánh Tráng Thịt Heo' : 'Pork Rolls',
      category: isVietnamese ? 'Đặc sản ẩm thực Đà Nẵng' : 'Da Nang Culinary Specialty',
      confidence: 95,
      desc: isVietnamese ? MOCK_SPECIALTIES[2].story : MOCK_SPECIALTIES[2].storyEn,
      howToEat: isVietnamese ? MOCK_SPECIALTIES[2].howToEat : MOCK_SPECIALTIES[2].howToEatEn,
      placeId: 'dn05',
      matchedPlace: {
        name: 'Đặc Sản Trần (Bánh Tráng Cuốn Thịt Heo)',
        address: '04 Lê Duẩn, Hải Châu, Đà Nẵng',
        cost: '120.000đ - 160.000đ',
      },
    },
    banhmiphuong: {
      url: 'https://raw.githubusercontent.com/thanhvuvn/Travel/main/backend/public/images/ha03.jpg',
      title: isVietnamese ? MOCK_SPECIALTIES[3].name : MOCK_SPECIALTIES[3].nameEn,
      emoji: '🥖',
      shortLabel: isVietnamese ? 'Bánh Mì Phượng' : 'Banh Mi Phuong',
      category: isVietnamese ? 'Ẩm thực đường phố Hội An' : 'Hoi An Street Food',
      confidence: 98,
      desc: isVietnamese ? MOCK_SPECIALTIES[3].story : MOCK_SPECIALTIES[3].storyEn,
      howToEat: isVietnamese ? MOCK_SPECIALTIES[3].howToEat : MOCK_SPECIALTIES[3].howToEatEn,
      placeId: 'ha03',
      matchedPlace: {
        name: 'Bánh Mì Phượng Hội An',
        address: '2B Phan Chu Trinh, Minh An, Hội An',
        cost: '30.000đ - 45.000đ',
      },
    },
    caurong: {
      url: 'https://raw.githubusercontent.com/thanhvuvn/Travel/main/backend/public/images/dn02.jpg',
      title: isVietnamese ? 'Cầu Rồng Đà Nẵng' : 'Dragon Bridge Da Nang',
      emoji: '🐉',
      shortLabel: isVietnamese ? 'Cầu Rồng' : 'Dragon Bridge',
      category: isVietnamese ? 'Địa danh biểu tượng' : 'Iconic Landmark',
      confidence: 98,
      desc: isVietnamese
        ? 'Cây cầu thép dài 666m hình con rồng vươn mình ra biển lớn, có khả năng phun lửa và phun nước vào 21h thứ Bảy và Chủ Nhật.'
        : 'A 666m steel dragon-shaped bridge stretching toward the sea, breathing real fire and water every Saturday and Sunday at 21:00.',
      placeId: 'dn02',
      matchedPlace: {
        name: 'Cầu Rồng Phun Lửa',
        address: 'Bắc Mỹ Phú, Sơn Trà, Đà Nẵng',
        cost: isVietnamese ? 'Miễn phí' : 'Free',
      },
    },
  };

  const photo = React.useRef<{imageBase64:string; mimeType:string} | null>(null);
  const [scanError, setScanError] = useState('');
  const recognized = !!customImageUri && analysis?.source === 'gemini' && analysis.confidence > 0;
  const currentSample = sampleImages[activeVisionSample] ?? sampleImages.miquang;

  const handleAdd = () => {
    if (customImageUri && !analysis?.matchedPlace) {
      Alert.alert(isVietnamese ? 'Chưa tìm thấy địa điểm phù hợp' : 'No matching place found', isVietnamese ? 'Ảnh này chưa khớp với địa điểm nào đang hoạt động.' : 'This image did not match an active place.');
      return;
    }
    const placeId = analysis?.matchedPlace?.id ?? currentSample.placeId;
    const place = places.find((p) => p.id === placeId);
    if (!place || !place.is_active) {
      Alert.alert(
        isVietnamese ? 'Không khả dụng' : 'Unavailable',
        isVietnamese ? 'Địa điểm này đang tạm ẩn khỏi hệ thống.' : 'This place is temporarily hidden.'
      );
      return;
    }
    if (plan && plan.days[0].items.some((it) => it.place_id === place.id)) {
      Alert.alert(
        isVietnamese ? 'Đã có trong lịch' : 'Already in itinerary',
        isVietnamese ? `${place.name} đã nằm trong Ngày 1.` : `${place.name} is already in Day 1.`
      );
      return;
    }
    const createdNew = !plan;
    addPlaceToDay(0, place);
    Alert.alert(
      isVietnamese ? 'Đã thêm' : 'Added!',
      createdNew
        ? isVietnamese
          ? `Đã tạo lịch trình mới và thêm ${place.name} vào Ngày 1.`
          : `Created a new itinerary and added ${place.name} to Day 1.`
        : isVietnamese
        ? `Đã thêm ${place.name} vào Ngày 1.`
        : `Added ${place.name} to Day 1.`,
      [
        { text: isVietnamese ? 'Ở lại' : 'Stay here', style: 'cancel' },
        { text: isVietnamese ? 'Xem lịch trình' : 'View Itinerary', onPress: () => onAddToItinerary?.() },
      ]
    );
  };

  // ---------- TRẠNG THÁI TỪ CHỐI CAMERA ----------
  if (sim.cameraDenied) {
    return (
      <View style={[styles.container, { backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center', padding: 32 }]}>
        <View style={{ width: 100, height: 100, borderRadius: 50, backgroundColor: theme.roseLight, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
          <Ionicons name="videocam-off-outline" size={46} color={theme.rose} />
        </View>
        <Text style={{ fontSize: 17, fontWeight: '800', color: theme.text }}>
          {isVietnamese ? 'Chưa cấp quyền camera' : 'Camera permission required'}
        </Text>
        <Text style={{ fontSize: 13, color: theme.textMuted, textAlign: 'center', lineHeight: 20, marginTop: 8 }}>
          {isVietnamese
            ? 'Vivu AI cần camera để chụp món ăn hoặc địa điểm. Bạn có thể cấp quyền trong Cài đặt, hoặc chọn ảnh có sẵn từ thư viện.'
            : 'Vivu AI needs camera access to snap dishes or landmarks. Grant permission or pick a photo from your library.'}
        </Text>
        <TouchableOpacity
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.primary, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 14, marginTop: 18 }}
          onPress={() => setSim({ cameraDenied: false })}
        >
          <Ionicons name="camera" size={16} color="#fff" />
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>
            {isVietnamese ? 'Cấp quyền camera' : 'Grant camera access'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 14, marginTop: 10 }}
          onPress={() => setSim({ cameraDenied: false })}
        >
          <Ionicons name="images-outline" size={16} color={theme.text} />
          <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>
            {isVietnamese ? 'Chọn ảnh từ thư viện' : 'Choose from library'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  const scanSample = async (key: VisionSampleKey) => {
    if (isScanning) return;
    setAnalysis(null);
    setActiveVisionSample(key);
    photo.current = null;
    setCustomImageUri(null);
    setIsScanning(true);
    try {
      setAnalysis(await analyzeVision({ sampleKey: key, lang: isVietnamese ? 'vi' : 'en' }));
    } catch (error) {
      Alert.alert(isVietnamese ? 'Không thể phân tích ảnh' : 'Could not analyze image', error instanceof Error ? error.message : 'Please try again.');
      setAnalysis(null);
    } finally {
      setIsScanning(false);
    }
  };

  const analyzePhoto = async () => {
    if (!photo.current || isScanning) return;
    setIsScanning(true);
    setScanError('');
    setAnalysis(null);
    try {
      const result = await analyzeVision({ ...photo.current, lang: isVietnamese ? 'vi' : 'en' });
      if (result.source === 'gemini' && result.confidence > 0) setAnalysis(result);
      else setScanError(isVietnamese ? 'Chưa có kết quả từ Gemini. Thử quét lại hoặc chọn ảnh rõ hơn.' : 'No result from Gemini. Try again or choose a clearer photo.');
    } catch (e) {
      setScanError(e instanceof Error ? e.message : 'Không thể phân tích ảnh.');
    } finally { setIsScanning(false); }
  };

  const scanPickedImage = async (useCamera: boolean) => {
    if (isScanning) return;
    try {
      const permission = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(isVietnamese ? 'Cần quyền truy cập' : 'Permission required', isVietnamese ? 'Hãy cấp quyền để chọn hoặc chụp ảnh.' : 'Allow access to choose or take a photo.');
        return;
      }
      const result = useCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.45, base64: true })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.45, base64: true });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset?.base64) throw new Error(isVietnamese ? 'Không đọc được ảnh. Hãy chọn lại.' : 'Unable to read image.');
      const imageBase64 = asset.base64.replace(/^data:image\/[^;]+;base64,/, '');
      if (imageBase64.length > 5100000) throw new Error(isVietnamese ? 'Ảnh quá lớn. Hãy cắt gọn hoặc chọn ảnh nhỏ hơn.' : 'Crop the photo or use a smaller image.');
      const mimeType = imageBase64.startsWith('/9j/') ? 'image/jpeg' :
        imageBase64.startsWith('iVBOR') ? 'image/png' : asset.mimeType || 'image/jpeg';
      photo.current = {imageBase64,mimeType};
      setCustomImageUri(asset.uri);
      await analyzePhoto();
    } catch (error) {
      Alert.alert(isVietnamese ? 'Không thể phân tích ảnh' : 'Could not analyze image', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const sampleKeys: VisionSampleKey[] = [
    'miquang',
    'caolau',
    'banhtrangthitheo',
    'banhmiphuong',
    'caurong',
  ];

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <View
        style={[
          styles.header,
          { backgroundColor: theme.surface, borderBottomColor: theme.border },
        ]}
      >
        <View style={[styles.badgeWrap, { backgroundColor: theme.blueLight }]}>
          <Ionicons name="sparkles" size={12} color={theme.accent} />
          <Text style={[styles.badgeText, { color: theme.accent }]}>GEMINI VISION AI</Text>
        </View>
        <Text style={[styles.headerTitle, { color: theme.text }]}>
          {t('vision_title')}
        </Text>
        <Text style={[styles.headerSub, { color: theme.textMuted }]}>
          {t('vision_sub')}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.viewfinderContainer}>
          <Image source={{ uri: customImageUri ?? currentSample.url }} style={styles.previewImage} />
          <LaserSweep color={theme.accent} height={216} fast={isScanning} />

          <View style={[styles.corner, styles.cornerTL, { borderColor: theme.accent }]} />
          <View style={[styles.corner, styles.cornerTR, { borderColor: theme.accent }]} />
          <View style={[styles.corner, styles.cornerBL, { borderColor: theme.accent }]} />
          <View style={[styles.corner, styles.cornerBR, { borderColor: theme.accent }]} />

          <View style={styles.scanStatusPill}>
            {isScanning ? (
              <View style={styles.scanningRow}>
                <ActivityIndicator size="small" color="#fff" />
                <Text style={styles.scanStatusText}>{t('vision_analyzing')}</Text>
              </View>
            ) : (
              <View style={styles.scanningRow}>
                <Ionicons name={recognized ? 'checkmark-circle' : customImageUri ? 'alert-circle' : 'images-outline'} size={14} color={recognized ? '#10B981' : '#fff'} />
                <Text style={styles.scanStatusText}>{recognized ? t('vision_done') : customImageUri
                  ? (isVietnamese ? 'Chưa nhận diện được' : 'Not recognized')
                  : (isVietnamese ? 'Ảnh mẫu' : 'Sample photo')}</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.sampleSwitcherSection}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 8, alignItems: 'center', marginBottom: 10 }}>
            <Text style={[styles.switcherLabel, { color: theme.textSub, marginBottom: 0 }]}>
              {t('vision_pick_sample')}
            </Text>
            <View style={{ flexDirection: 'row', gap: 18, paddingVertical: 5 }}>
              <TouchableOpacity onPress={() => scanPickedImage(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="camera-outline" size={13} color={theme.primaryLight} />
                <Text style={{ fontSize: 10, fontWeight: '700', color: theme.primaryLight }}>{isVietnamese ? 'Chụp ảnh' : 'Take photo'}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => scanPickedImage(false)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="images-outline" size={13} color={theme.primaryLight} />
                <Text style={{ fontSize: 10, fontWeight: '700', color: theme.primaryLight }}>{t('vision_upload')}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {sampleKeys.map((key) => {
              const item = sampleImages[key];
              const isSelected = !customImageUri && activeVisionSample === key;
              return (
                <ScalePress
                  key={key}
                  style={[
                    styles.sampleChipBtn,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                    isSelected && {
                      backgroundColor: theme.blueLight,
                      borderColor: theme.primaryLight,
                    },
                  ]}
                  onPress={() => scanSample(key)}
                >
                  <Text style={styles.sampleBtnEmoji}>{item.emoji}</Text>
                  <Text
                    style={[
                      styles.sampleBtnText,
                      { color: isSelected ? theme.primaryLight : theme.text },
                    ]}
                  >
                    {item.shortLabel}
                  </Text>
                </ScalePress>
              );
            })}
          </ScrollView>
        </View>

        {isScanning ? (
          <PulseView
            style={[
              styles.resultCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
              <View style={{ width: 120, height: 18, borderRadius: 6, backgroundColor: theme.border }} />
              <View style={{ width: 90, height: 18, borderRadius: 6, backgroundColor: theme.border }} />
            </View>
            <View style={{ width: '75%', height: 20, borderRadius: 6, backgroundColor: theme.border, marginBottom: 10 }} />
            <View style={{ width: '100%', height: 12, borderRadius: 6, backgroundColor: theme.border, marginBottom: 6 }} />
            <View style={{ width: '90%', height: 12, borderRadius: 6, backgroundColor: theme.border, marginBottom: 14 }} />
            <View style={{ width: '100%', height: 58, borderRadius: 12, backgroundColor: theme.border }} />
          </PulseView>
        ) : customImageUri && !analysis ? (
          <View style={[styles.resultCard, {backgroundColor:theme.surface}]}>
            <Text style={{color:theme.textMuted}}>{scanError}</Text>
            <TouchableOpacity onPress={analyzePhoto} style={{paddingVertical:14}}>
              <Text style={{color:theme.primaryLight,fontWeight:'700'}}>{isVietnamese ? 'Quét lại ảnh này' : 'Retry this photo'}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FadeInView
              triggerKey={`${activeVisionSample}-${analysis?.title ?? ''}`}
            duration={300}
            slideOffset={12}
            style={[
              styles.resultCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            {!customImageUri && <Text style={{color:theme.secondary,marginBottom:8,fontSize:12}}>{isVietnamese ? 'Thông tin mẫu · Chọn ảnh thật để quét bằng AI' : 'Sample result · Choose a photo for AI analysis'}</Text>}
            <View style={styles.resultHeader}>
              <View style={[styles.categoryBadge, { backgroundColor: theme.blueLight }]}>
                <Text style={[styles.categoryBadgeText, { color: theme.primaryLight }]}>
                  {analysis ? ((analysis.matchedPlace?.category === 'food' && isVietnamese ? 'Ẩm thực' : analysis.matchedPlace?.category) ?? (isVietnamese ? 'Chưa khớp địa điểm' : 'No place match')) : currentSample.category}
                </Text>
              </View>
              <View style={styles.confidenceBadge}>
                <Ionicons name="flash" size={12} color={theme.emerald} />
                <Text style={[styles.confidenceText, { color: theme.emerald }]}>
                  {t('vision_confidence')} {analysis?.confidence ?? currentSample.confidence}%
                </Text>
              </View>
            </View>

            <Text style={[styles.resultTitle, { color: theme.text }]}>{analysis ? analysis.title : currentSample.title}</Text>
            <Text style={[styles.resultDesc, { color: theme.textMuted }]}>{analysis ? analysis.description : currentSample.desc}</Text>

            {Boolean(analysis ? analysis.howToEat : currentSample.howToEat) && (
              <View
                style={[
                  styles.howToEatBox,
                  { backgroundColor: theme.amberLight, borderColor: theme.amber },
                ]}
              >
                <Text style={{ fontSize: 10, fontWeight: '800', color: theme.secondary }}>
                  {t('vision_how_to_eat')}
                </Text>
                <Text style={{ fontSize: 10, color: theme.text, lineHeight: 15, marginTop: 2 }}>
                  {analysis ? analysis.howToEat : currentSample.howToEat}
                </Text>
              </View>
            )}

            {(!analysis || analysis.matchedPlace) && (
              <View style={[styles.matchedSection, { borderTopColor: theme.border }]}>
                <Text style={[styles.matchedLabel, { color: theme.textSub }]}>
                  {t('vision_matched_label')}
                </Text>
                <View
                  style={[
                    styles.matchedBox,
                    { backgroundColor: theme.bg, borderColor: theme.border },
                  ]}
                >
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={[styles.matchedName, { color: theme.text }]}>
                      {analysis?.matchedPlace ? analysis.matchedPlace.name : currentSample.matchedPlace.name}
                    </Text>
                    <Text style={[styles.matchedAddress, { color: theme.textSub }]}>
                      {analysis ? (analysis.story || analysis.description) : currentSample.matchedPlace.address}
                    </Text>
                    <View style={styles.matchedMeta}>
                      <Text style={[styles.matchedCost, { color: theme.emerald }]}>
                        {analysis?.matchedPlace ? formatCurrency(analysis.matchedPlace.avg_cost) : currentSample.matchedPlace.cost}
                      </Text>
                      <Text style={[styles.matchedDistance, { color: theme.textMuted }]}>
                        •{' '}
                        {(() => {
                          if (!userCoords || !analysis?.matchedPlace) return isVietnamese ? 'Chưa có khoảng cách' : 'Distance unavailable';
                          const km = roadDistance(userCoords,analysis.matchedPlace);
                          if (km == null) return isVietnamese ? 'Chưa có tuyến' : 'No route';
                          return (isVietnamese ? 'Đường bộ ≈ ' : 'By road ≈ ') + formatDistance(km);
                        })()}
                      </Text>
                    </View>
                  </View>

                  <ScalePress
                    style={[styles.addBtn, { backgroundColor: theme.primary }]}
                    onPress={handleAdd}
                  >
                    <Ionicons name="add" size={16} color="#fff" />
                    <Text style={styles.addBtnText}>{t('vision_add_btn')}</Text>
                  </ScalePress>
                </View>
              </View>
            )}
          </FadeInView>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    alignItems: 'center',
  },
  badgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    gap: 4,
    marginBottom: 4,
  },
  badgeText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  headerTitle: { fontSize: 15, fontWeight: '800' },
  headerSub: { fontSize: 10, marginTop: 2 },
  scrollContent: { padding: 16, paddingBottom: 30 },
  viewfinderContainer: {
    height: 220,
    backgroundColor: '#070D18',
    borderRadius: 20,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 2,
    borderColor: 'rgba(56, 189, 248, 0.4)',
    borderStyle: 'dashed',
  },
  previewImage: { width: '100%', height: '100%' },
  scannerLaser: { position: 'absolute', left: 0, right: 0, top: '48%', height: 2 },
  corner: { position: 'absolute', width: 20, height: 20 },
  cornerTL: { top: 8, left: 8, borderTopWidth: 3, borderLeftWidth: 3 },
  cornerTR: { top: 8, right: 8, borderTopWidth: 3, borderRightWidth: 3 },
  cornerBL: { bottom: 8, left: 8, borderBottomWidth: 3, borderLeftWidth: 3 },
  cornerBR: { bottom: 8, right: 8, borderBottomWidth: 3, borderRightWidth: 3 },
  scanStatusPill: {
    position: 'absolute',
    bottom: 10,
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  scanningRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  scanStatusText: { fontSize: 10, fontWeight: '700', color: '#fff' },
  sampleSwitcherSection: { marginTop: 14 },
  switcherLabel: { fontSize: 10, marginBottom: 6 },
  switcherButtonsRow: { flexDirection: 'row', gap: 8 },
  sampleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  sampleBtnEmoji: { fontSize: 14 },
  sampleBtnText: { fontSize: 11, fontWeight: '700' },
  sampleBtnCustom: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  sampleBtnCustomText: { fontSize: 11, fontWeight: '600' },
  resultCard: { marginTop: 16, borderRadius: 18, padding: 14, borderWidth: 1 },
  resultHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  categoryBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  categoryBadgeText: { fontSize: 9, fontWeight: '700' },
  confidenceBadge: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  confidenceText: { fontSize: 10, fontWeight: '800' },
  resultTitle: { fontSize: 14, fontWeight: '800' },
  resultDesc: { fontSize: 11, lineHeight: 16, marginTop: 4 },
  matchedSection: { marginTop: 12, paddingTop: 10, borderTopWidth: 1 },
  matchedLabel: { fontSize: 10, marginBottom: 8, fontWeight: '600' },
  matchedBox: {
    borderRadius: 14,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
  },
  matchedName: { fontSize: 12, fontWeight: '700' },
  matchedAddress: { fontSize: 9, marginTop: 2 },
  matchedMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  matchedCost: { fontSize: 10, fontWeight: '700' },
  matchedDistance: { fontSize: 9, marginLeft: 4 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    gap: 4,
  },
  sampleChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  howToEatBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  addBtnText: { color: '#fff', fontSize: 11, fontWeight: '700' },
});
