import { MOCK_TRAVEL_EVENTS } from '../data/mockEvents';
import { shareCsv } from '../services/exportFiles';
import { Chips } from '../components/DiscoverTools';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  useWindowDimensions,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useAdminData, uploadPhoto } from '../services/admin';
import { AdminDialog, AdminEmpty, AdminMap, Dialog, DropZone, InboxMenu } from '../components/AdminTools';
import { apiRequest } from '../services/api';
import { MapPoint } from '../utils/mapHtml';
import { useTheme } from '../context/ThemeContext';
import { AdminOverview } from '../components/AdminOverview';
import { AdminSidebar, AdminImage, CategorySelect, FormSheet, PageControls } from '../components/AdminControls';
import { FadeInView, PulseView } from '../components/AnimatedUI';
import { Area, Category, Place } from '../types';
import { Alert } from '../utils/dialog';
import { formatCurrency } from '../utils/format';
import { GingerAdminTabs } from '../components/GingerAdminTabs';

type AdminTab = 'places' | 'users' | 'reviews' | 'overview';

interface AdminScreenProps {
  onLogout: () => void;
  onPreviewUserApp?: () => void;
}

export const AdminScreen: React.FC<AdminScreenProps> = ({
  onLogout,
  onPreviewUserApp,
}) => {
  const { theme, toggleTheme } = useTheme();
  const { user } = useAuth();
  const [moderationTab, setModerationTab] = useState<'reviews' | 'suggestions' | 'reports'>('reviews');
  const wide = useWindowDimensions().width >= 980 && Platform.OS === 'web';
  const [history, setHistory] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [page, setPage] = useState(1);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const goPage = useCallback((n: number) => {
    setPage(n);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, []);
  const selectTab = (tab: AdminTab) => {
    setActiveTab(tab);
    if (tab === 'reviews') setHistory(false);
    goPage(1);
  };
  const [userQuery, setUserQuery] = useState('');
  const [accountFilter, setAccountFilter] = useState<'all' | 'locked' | 'active'>('all');
  const [showPrompt, setShowPrompt] = useState(false);
  const [hovered, setHovered] = useState('');
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const searchRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const confirm = (title: string, message: string, buttons: { text: string; style?: string; onPress?: () => void }[]) => {
    const action = buttons.find(item => item.style !== 'cancel' && item.onPress);
    if (action?.onPress) setDialog({ title, message, label: action.text, destructive: action.style === 'destructive', accept: action.onPress });
  };
  const [inboxOpen, setInboxOpen] = useState(false);
  const [upload, setUpload] = useState<number | null>(null);
  const [examplePlaces, setExamplePlaces] = useState<MapPoint[]>([]);
  const lastSuggestion = useRef<{ count: number; id?: string } | null>(null);
  const [notice, setNotice] = useState<{ message: string; failed: boolean } | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(null), notice.failed ? 5000 : 2600);
    return () => clearTimeout(timeout);
  }, [notice]);
  const notify = (message: string) => setNotice({ message, failed: false });
  const runAction = async (action: () => Promise<void>, message: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await action();
      notify(message);
    } catch (e) {
      setNotice({ failed: true, message: e instanceof Error ? e.message : 'Thao tác thất bại.' });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const [resetting, setResetting] = useState(false);
  const [saving, setSaving] = useState(false);
  const showError = (e: unknown) => Alert.alert('Lỗi', e instanceof Error ? e.message : 'Thao tác thất bại.');
  const [filterArea, setFilterArea] = useState<Area | 'all'>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [sortBy, setSortBy] = useState<'default' | 'rating_desc' | 'cost_asc' | 'cost_desc' | 'name_asc'>('default');
  const [searchQuery, setSearchQuery] = useState('');

  const kind = activeTab === 'reviews' ? moderationTab : activeTab;
  const filters = activeTab === 'places' ? { q: searchQuery, sort: sortBy, status: filterStatus, area: filterArea }
    : activeTab === 'users' ? { q: userQuery, status: accountFilter } : { history: String(history) };
  const {
    places, accounts, inbox, inboxReady, inboxError, counts, size, error, isLoading, refresh, exportPlaces,
    queueReviews, queueSuggestions, queueReports, resetPlacesToDefault,
    addPlace, updatePlace, deletePlace, togglePlaceActive, toggleUserLock, setReviewStatus, deleteReview,
    approveSuggestion, rejectSuggestion, resolveReport,
  } = useAdminData(kind, page, Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== undefined)), goPage);
  useEffect(() => {
    if (!inboxReady || busy) return;
    const previous = lastSuggestion.current;
    const latest = inbox.latest;
    lastSuggestion.current = { count: inbox.suggestions, id: latest?.id };
    if (previous && latest && previous.id !== latest.id && inbox.suggestions > previous.count) {
      const timer = setTimeout(() => setNotice({ message: 'Đề xuất mới · ' + latest.name, failed: false }), 0);
      return () => clearTimeout(timer);
    }
  }, [inboxReady, inbox, busy]);
  const totalModeration = inbox.reviews + inbox.suggestions + inbox.reports;
  const currentPage = page;
  const pageCount = Math.max(1, Math.ceil(size / 10));
  const selectQueue = (queue: typeof moderationTab) => {
    setModerationTab(queue);
    selectTab('reviews');
    refresh();
  };
  const [originalPhoto, setOriginalPhoto] = useState('');
  // Modal thêm / sửa địa điểm
  const [isPlaceModalOpen, setIsPlaceModalOpen] = useState(false);
  const [editingPlaceId, setEditingPlaceId] = useState<string | null>(null);

  // Form state
  const [formName, setFormName] = useState('');
  const [formArea, setFormArea] = useState<Area>('danang');
  const [formCategory, setFormCategory] = useState<Category>('food');
  const [formType, setFormType] = useState('Quán ăn đặc sản');
  const [formLat, setFormLat] = useState('16.0612');
  const [formLng, setFormLng] = useState('108.2198');
  const [formCost, setFormCost] = useState('50000');
  const [formHours, setFormHours] = useState('07:00 - 22:00');
  const [formDesc, setFormDesc] = useState('');
  const [formImage, setFormImage] = useState(
    'https://raw.githubusercontent.com/thanhvuvn/Travel/main/backend/public/images/dn01.jpg'
  );
  const weatherLabels = { all: 'Mọi thời tiết', indoor: 'Trong nhà', sunny: 'Trời nắng', rainy: 'Trời mưa' };
  const seasonLabels = {spring:'Xuân',summer:'Hạ',autumn:'Thu',winter:'Đông'};
  const [weather,setWeather] = useState<keyof typeof weatherLabels>('all');
  const [events,setEvents] = useState('');
  const [seasons,setSeasons] = useState<(keyof typeof seasonLabels)[]>([]);
  const [formTags, setFormTags] = useState('đặc sản, ẩm thực');

  const PRESET_IMAGES = [
    {
      label: '🍜 Ẩm thực',
      url: 'https://raw.githubusercontent.com/thanhvuvn/Travel/main/backend/public/images/dn01.jpg',
    },
    {
      label: '🏖️ Bãi biển',
      url: 'https://raw.githubusercontent.com/thanhvuvn/Travel/main/backend/public/images/dn03.jpg',
    },
    {
      label: '🏮 Phố cổ',
      url: 'https://raw.githubusercontent.com/thanhvuvn/Travel/main/backend/public/images/ha01.jpg',
    },
    {
      label: '☕ Cà phê',
      url: 'https://raw.githubusercontent.com/thanhvuvn/Travel/main/backend/public/images/dn08.jpg',
    },
  ];

  const readPhoto = (file: File) => {
    if (file.size > 3 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      Alert.alert('Ảnh không phù hợp', 'Chọn JPG, PNG hoặc WebP tối đa 3 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === 'string') setFormImage(reader.result); };
    reader.readAsDataURL(file);
  };
  const handlePickLocalImage = async () => {
    if (Platform.OS === 'web') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/webp';
      input.onchange = () => { if (input.files?.[0]) readPhoto(input.files[0]); };
      input.click();
      return;
    }
    try {
      const picker = await import('expo-image-picker');
      const result = await picker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.72 });
      if (result.canceled) return;
      const data = result.assets[0].base64;
      if (!data || data.length > 4194304) return Alert.alert('Ảnh không phù hợp', 'Chọn ảnh tối đa 3 MB.');
      setFormImage('data:image/jpeg;base64,' + data);
    } catch (e) { showError(e); }
  };

  const activePlacesCount = counts.active ?? 0;
  const daNangCount = counts.danang ?? 0;
  const hoiAnCount = (counts.all ?? 0) - daNangCount;
  const lockedUsersCount = counts.locked ?? 0;
  const openAddModal = () => {
    setOriginalPhoto('');
    setEditingPlaceId(null);
    setFormImage(PRESET_IMAGES[0].url);
    setFormName('');
    setFormArea('danang');
    setFormCategory('food');
    setFormType('Quán ăn đặc sản');
    setFormLat('16.0612');
    setFormLng('108.2198');
    setFormCost('50000');
    setFormHours('07:00 - 22:00');
    setFormDesc('');
    setWeather('all'); setEvents(''); setSeasons([]);
    setFormTags('đặc sản, ẩm thực');
    setIsPlaceModalOpen(true);
  };

  const openEditModal = (place: Place) => {
    setOriginalPhoto(place.image);
    setEditingPlaceId(place.id);
    setFormName(place.name);
    setFormArea(place.area);
    setFormCategory(place.category);
    setFormType(place.type);
    setFormLat(place.lat.toString());
    setFormLng(place.lng.toString());
    setFormCost(place.avg_cost.toString());
    setFormHours(place.open_hours);
    setFormDesc(place.description);
    setFormImage(place.image);
    setWeather(place.weather_suitability ?? 'all');
    setEvents((place.events ?? []).join(', '));
    setSeasons((place.seasons ?? []).filter((v):v is keyof typeof seasonLabels=>v!=='all'));
    setFormTags(place.tags.join(', '));
    setIsPlaceModalOpen(true);
  };

  const handleSavePlace = async () => {
    if (saving) return;
    if (!formName.trim()) {
      Alert.alert('Lỗi', 'Vui lòng nhập tên địa điểm');
      return;
    }

    if ([formLat, formLng, formCost].some(v => !v.trim() || !Number.isFinite(Number(v)))) {
      Alert.alert('Lỗi', 'Tọa độ và chi phí phải là số hợp lệ.');
      return;
    }
    if (Math.abs(Number(formLat)) > 90 || Math.abs(Number(formLng)) > 180 ||
        !Number.isInteger(Number(formCost)) || Number(formCost) < 0 || Number(formCost) > 2147483647) {
      Alert.alert('Kiểm tra địa điểm', 'Vĩ độ từ -90 đến 90, kinh độ từ -180 đến 180. Giá phải là số nguyên không âm trong phạm vi cho phép.');
      return;
    }
    const placeData = {
      name: formName.trim(),
      area: formArea,
      category: formCategory,
      type: formType.trim() || 'Địa điểm tham quan',
      lat: Number(formLat),
      lng: Number(formLng),
      avg_cost: Number(formCost),
      open_hours: formHours.trim() || 'Cả ngày',
      description: formDesc.trim() || 'Điểm đến hấp dẫn tại Đà Nẵng - Hội An',
      image: formImage.trim(),
      weather_suitability: weather,
      events: events.split(',').map(v=>v.trim()).filter(Boolean),
      seasons: seasons.length ? seasons : ['all'],
      tags: formTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };

    setSaving(true);
    try {
      if (placeData.image.startsWith('data:') && placeData.image !== originalPhoto) {
        setUpload(0);
        placeData.image = await uploadPhoto(placeData.image, setUpload);
      }
      if (editingPlaceId) {
        const { image, ...fields } = placeData;
        const unchanged = originalPhoto === image;
        await updatePlace(editingPlaceId, unchanged ? fields : placeData);
        notify('Đã cập nhật địa điểm.');
      } else {
        await addPlace(placeData);
        notify('Đã thêm địa điểm.');
      }
      setIsPlaceModalOpen(false);
    } catch (e) { showError(e); } finally { setSaving(false); setUpload(null); }
  };

  const handleDeletePlace = (place: Place) => {
    confirm(
      'Xác nhận ẩn',
      `Ẩn địa điểm "${place.name}"? Lịch trình, yêu thích và đánh giá được giữ nguyên.`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Ẩn địa điểm',
          style: 'destructive',
          onPress: () => { void runAction(() => deletePlace(place.id), 'Đã ẩn địa điểm.'); },
        },
      ]
    );
  };

  const handleResetDemoData = () => {
    if (resetting) return;
    confirm('Khôi phục dữ liệu mẫu',
      'Khôi phục thông tin và bật lại các địa điểm mẫu. Địa điểm thêm mới, tài khoản, đánh giá, yêu thích và lịch trình được giữ nguyên. Chỉ dùng trên database local/test.', [
        { text: 'Hủy', style: 'cancel' },
        { text: 'Khôi phục', onPress: async () => {
          setResetting(true);
          try {
            const count = await resetPlacesToDefault();
            notify(`Đã khôi phục ${count} địa điểm mẫu từ backend.`);
          } catch (e) { showError(e); }
          finally { setResetting(false); }
        } },
      ]);
  };

  const handleExportCSV = async () => {
    let filteredPlaces: Place[];
    try { filteredPlaces = await exportPlaces(); } catch (e) { showError(e); return; }
    const header = 'ID,Ten dia diem,Khu vuc,Danh muc,Chi phi (VND),Danh gia,Gio mo cua,Trang thai AI';
    const csvText = (value: string) => '"' + value.replace(/^(?=\s*[=+@-])/, "'").replaceAll('"','""') + '"';
    const rows = filteredPlaces.map((p) => {
      const areaLabel = p.area === 'danang' ? 'Da Nang' : 'Hoi An';
      const statusLabel = p.is_active ? 'Dang bat' : 'Tam an';
      const safeName = csvText(p.name);
      const safeHours = csvText(p.open_hours);
      return `${csvText(p.id)},${safeName},${areaLabel},${csvText(p.category)},${p.avg_cost},${p.rating},${safeHours},${statusLabel}`;
    });
    const csvContent = '\uFEFF' + [header, ...rows].join('\n');

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      try {
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `vivu_places_${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        notify(`Đã tải xuống ${filteredPlaces.length} địa điểm.`);
        return;
      } catch {
        // fallback below
      }
    }

    try {
      await shareCsv(csvContent);
    } catch {
      Alert.alert('Thông báo', 'Không thể xuất file trên thiết bị này.');
    }
  };

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const handle = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey || busy || saving) return;
      if (e.key === 'Escape') {
        if (dialog) setDialog(null);
        else if (photo) setPhoto('');
        else if (inboxOpen) setInboxOpen(false);
        else if (isPlaceModalOpen) setIsPlaceModalOpen(false);
        return;
      }
      if (dialog || photo || inboxOpen || isPlaceModalOpen || document.querySelector('[aria-modal="true"]') ||
          (e.target instanceof HTMLElement && e.target.matches('textarea,input,[contenteditable]'))) return;
      if (e.key === '/') {
        e.preventDefault();
        if (activeTab !== 'places' && activeTab !== 'users') selectTab('places');
        requestAnimationFrame(() => searchRef.current?.focus());
      }
      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        selectTab('places');
        openAddModal();
      }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  });
  const titles = { places: 'Địa điểm', users: 'Người dùng', reviews: 'Kiểm duyệt', overview: 'Tổng quan' };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg, flexDirection: 'row' }]}>
      {wide && <AdminSidebar current={activeTab} count={totalModeration} select={selectTab} />}
      <View style={styles.container}>
      {/* HEADER QUẢN TRỊ */}
      <View
        style={[
          styles.header,
          { backgroundColor: theme.surface, borderBottomColor: theme.border },
        ]}
      >
        <View style={[styles.headerTop, wide && styles.wideHeader]}>
          <View>
            <View style={styles.headerActionsRow}>
              <TouchableOpacity accessibilityLabel="Thông báo" onPress={() => setInboxOpen(true)} style={[styles.headerActionsRow, { padding: 5, backgroundColor: theme.blueLight, borderRadius: 9 }]}>
                <Ionicons size={19} name="notifications-outline" color={theme.primaryLight} />
                <Text style={{ color: theme.primaryLight, fontWeight: '800' }}>{inboxError ? '!' : totalModeration}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityLabel="Đổi giao diện quản trị" hitSlop={6} onPress={toggleTheme}>
                <Ionicons size={21} name={theme.isDark ? 'sunny-outline' : 'moon-outline'} color={theme.text} />
              </TouchableOpacity>
              <Text style={[styles.headerTitle, { color: theme.text }]}>{wide ? titles[activeTab] : 'Vivu AI · Quản trị'}</Text>
            </View>
            {wide && <Text style={[styles.headerSub, { color: theme.textMuted }]}>{user?.email}</Text>}
          </View>
          <View style={styles.headerActionsRow}>
            {wide && <Text style={{ color: theme.textSub, fontSize: 11 }}>/ Tìm · N Thêm · Esc Đóng</Text>}
            {activeTab === 'places' && (
              <TouchableOpacity
                style={[styles.addBtn, { backgroundColor: theme.primary }]}
                onPress={openAddModal}
                activeOpacity={0.8}
              >
                <Ionicons name="add" size={16} color="#fff" />
                <Text style={styles.addBtnText}>Thêm điểm</Text>
              </TouchableOpacity>
            )}

            {onPreviewUserApp && (
              <TouchableOpacity
                style={[
                  styles.previewBtn,
                  { backgroundColor: theme.blueLight, borderColor: theme.primaryLight },
                ]}
                onPress={onPreviewUserApp}
                activeOpacity={0.8}
              >
                <Ionicons name="eye-outline" size={15} color={theme.primaryLight} />
                <Text style={[styles.previewBtnText, { color: theme.primaryLight }]}>
                  App Khách
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[
                styles.logoutAdminBtn,
                { backgroundColor: theme.roseLight, borderColor: theme.rose },
              ]}
              onPress={() => {
                confirm('Đăng xuất', 'Bạn muốn đăng xuất khỏi quyền Admin?', [
                  { text: 'Hủy', style: 'cancel' },
                  { text: 'Đăng xuất', style: 'destructive', onPress: onLogout },
                ]);
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="log-out-outline" size={15} color={theme.rose} />
              <Text style={[styles.logoutAdminBtnText, { color: theme.rose }]}>Đăng xuất</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ADMIN SUB-TABS (GINGER TABS SYNCED WITH VIVU AI) */}
        {!wide && <GingerAdminTabs
          activeTab={activeTab}
          totalModeration={totalModeration}
          onSelectTab={selectTab}
        />}
      </View>

      <ScrollView ref={scroll} key={activeTab} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <FadeInView duration={180} slideOffset={4}>
        {isLoading && activeTab !== 'overview' && <PulseView style={{ height: 48, backgroundColor: theme.border, borderRadius: 12, marginBottom: 10 }} />}
        {error && <TouchableOpacity onPress={() => refresh()}><Text style={{ color: theme.text, padding: 8 }}>{error} Nhấn để thử lại.</Text></TouchableOpacity>}
        {/* ========================================================= */}
        {/* TAB 1: QUẢN LÝ ĐỊA ĐIỂM (PLACES CRUD & TOGGLE AI) */}
        {/* ========================================================= */}
        {activeTab === 'places' && (
          <View>
            {/* Quick metrics */}
            <View style={styles.metricsRow}>
              <View
                style={[
                  styles.metricCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: theme.textSub }]}>Tổng số điểm</Text>
                <Text style={[styles.metricVal, { color: theme.text }]}>{(counts.all ?? 0)}</Text>
                <Text style={[styles.metricSub, { color: theme.primaryLight }]}>
                  {daNangCount} ĐN • {hoiAnCount} HA
                </Text>
              </View>

              <View
                style={[
                  styles.metricCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: theme.textSub }]}>AI có thể chọn</Text>
                <Text style={[styles.metricVal, { color: theme.emerald }]}>
                  {activePlacesCount}
                </Text>
                <Text style={[styles.metricSub, { color: theme.textMuted }]}>
                  Đang hiển thị
                </Text>
              </View>

              <View
                style={[
                  styles.metricCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: theme.textSub }]}>Tạm ẩn</Text>
                <Text style={[styles.metricVal, { color: theme.rose }]}>
                  {(counts.all ?? 0) - activePlacesCount}
                </Text>
                <Text style={[styles.metricSub, { color: theme.textMuted }]}>
                  Đang ẩn
                </Text>
              </View>
            </View>

            {/* Filter & Search Bar */}
            <View
              style={[
                styles.filterCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View
                style={[
                  styles.searchInputWrap,
                  { backgroundColor: theme.bg, borderColor: theme.border },
                ]}
              >
                <Ionicons name="search" size={16} color={theme.textSub} />
                <TextInput
                  style={[styles.searchInput, { color: theme.text }]}
                  ref={searchRef} placeholder="Tìm tên hoặc thẻ…" maxLength={200}
                  placeholderTextColor={theme.textSub}
                  value={searchQuery}
                  onChangeText={v => { setSearchQuery(v); setPage(1); }}
                />
              </View>

              <View style={styles.filterPillsRow}>
                {/* Area filter */}
                <View style={styles.pillsGroup}>
                  {(['all', 'danang', 'hoian'] as const).map((a) => (
                    <TouchableOpacity
                      key={a}
                      style={[
                        styles.filterPill,
                        { backgroundColor: theme.bg, borderColor: theme.border },
                        filterArea === a && {
                          backgroundColor: theme.primary,
                          borderColor: theme.primary,
                        },
                      ]}
                      onPress={() => { setFilterArea(a); setPage(1); }}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          { color: filterArea === a ? '#fff' : theme.textMuted },
                        ]}
                      >
                        {a === 'all' ? 'Tất cả vùng' : a === 'danang' ? 'Đà Nẵng' : 'Hội An'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Status filter */}
                <View style={styles.pillsGroup}>
                  {(['all', 'active', 'inactive'] as const).map((s) => (
                    <TouchableOpacity
                      key={s}
                      style={[
                        styles.filterPill,
                        { backgroundColor: theme.bg, borderColor: theme.border },
                        filterStatus === s && {
                          backgroundColor: theme.accent,
                          borderColor: theme.accent,
                        },
                      ]}
                      onPress={() => { setFilterStatus(s); setPage(1); }}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          { color: filterStatus === s ? '#fff' : theme.textMuted },
                        ]}
                      >
                        {s === 'all' ? 'Tất cả TT' : s === 'active' ? 'Đang bật' : 'Tạm ẩn'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Sắp xếp nhanh */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6, marginTop: 8 }}
              >
                {(
                  [
                    { key: 'default', label: 'Mặc định' },
                    { key: 'rating_desc', label: '★ Đánh giá cao' },
                    { key: 'cost_asc', label: 'Giá tăng dần' },
                    { key: 'cost_desc', label: 'Giá giảm dần' },
                    { key: 'name_asc', label: 'Tên A → Z' },
                  ] as const
                ).map((opt) => {
                  const active = sortBy === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      style={[
                        styles.filterPill,
                        { backgroundColor: theme.bg, borderColor: theme.border },
                        active && {
                          backgroundColor: theme.secondary,
                          borderColor: theme.secondary,
                        },
                      ]}
                      onPress={() => { setSortBy(opt.key); setPage(1); }}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          { color: active ? '#fff' : theme.textMuted },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Thanh tiện ích quản trị: Xuất CSV & Khôi phục mẫu */}
              <View style={styles.adminUtilsRow}>
                <TouchableOpacity
                  style={[
                    styles.adminUtilBtn,
                    { backgroundColor: theme.emeraldLight, borderColor: theme.emerald },
                  ]}
                  onPress={handleExportCSV}
                  activeOpacity={0.8}
                >
                  <Ionicons name="download-outline" size={14} color={theme.emerald} />
                  <Text style={[styles.adminUtilBtnText, { color: theme.emerald }]}>
                    Xuất CSV ({size})
                  </Text>
                </TouchableOpacity>

                {inbox.canRestore && (
                <TouchableOpacity
                  style={[
                    styles.adminUtilBtn,
                    { backgroundColor: theme.amberLight, borderColor: theme.amber },
                  ]}
                  disabled={resetting}
                  onPress={handleResetDemoData}
                  activeOpacity={0.8}
                >
                  <Ionicons name="refresh-outline" size={14} color={theme.secondary} />
                  <Text style={[styles.adminUtilBtnText, { color: theme.secondary }]}>
                    {resetting ? 'Đang khôi phục...' : 'Khôi phục mẫu gốc'}
                  </Text>
                </TouchableOpacity>)}
              </View>
            </View>

            <AdminMap />
            {/* Places List */}
            <View style={[styles.placesList, wide && { gap: 0, borderRadius: 14, overflow: 'hidden' }]}>
              {!isLoading && !error && !size && <AdminEmpty title="Không có địa điểm phù hợp." search />}
              {wide && <View style={[styles.tableRow, { borderColor: theme.border }]}>
                <Text style={{ width: 56, color: theme.textMuted }}>Ảnh</Text>
                <Text style={[styles.tableName, { color: theme.textMuted }]}>Địa điểm / Khu vực</Text>
                <Text style={{ width: 106, color: theme.textMuted }}>Giá trung bình</Text>
                <Text style={{ width: 110, color: theme.textMuted }}>Hiển thị</Text>
                <Text style={{ width: 118, color: theme.textMuted }}>Thao tác</Text>
              </View>}
              {places.map(place => wide ? (
                <View key={place.id} onPointerEnter={() => setHovered(place.id)} onPointerLeave={() => setHovered('')}
                  style={[styles.tableRow, { backgroundColor: hovered === place.id ? theme.blueLight : theme.surface, borderColor: theme.border },
                    { transitionProperty: 'background-color', transitionDuration: '150ms' } as React.ComponentProps<typeof View>['style']]}>
                  <TouchableOpacity style={{ width: 56, borderRadius: 10, overflow: 'hidden' }} onPress={() => setPhoto(place.image)}>
                    <Image source={{ uri: place.image }} style={{ width: 56, height: 48 }} />
                  </TouchableOpacity>
                  <View style={styles.tableName}>
                    <Text style={{ fontWeight: '700', color: theme.text }}>{place.name}</Text>
                    <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 4 }}>{place.area === 'danang' ? 'Đà Nẵng' : 'Hội An'} · {place.type}</Text>
                  </View>
                  <Text style={{ width: 106, color: theme.text }}>{formatCurrency(place.avg_cost)}</Text>
                  <View style={{ width: 110, flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    <Switch accessibilityLabel={'Hiển thị ' + place.name} value={place.is_active}
                      onValueChange={() => runAction(() => togglePlaceActive(place), 'Đã cập nhật hiển thị.')} />
                    <Text style={{ color: theme.textMuted }}>{place.is_active ? 'Bật' : 'Ẩn'}</Text>
                  </View>
                  <View style={{ width: 118, flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity style={[styles.smallActionBtn, { backgroundColor: theme.blueLight }]} onPress={() => openEditModal(place)}>
                      <Text style={{ color: theme.primaryLight }}>Sửa</Text>
                    </TouchableOpacity>
                    {place.is_active && <TouchableOpacity style={[styles.smallActionBtn, { backgroundColor: theme.roseLight }]} onPress={() => handleDeletePlace(place)}>
                      <Text style={{ color: theme.rose }}>Ẩn</Text>
                    </TouchableOpacity>}
                  </View>
                </View>
              ) : (
                <View
                  key={place.id}
                  style={[
                    styles.adminPlaceCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Phóng to ảnh" onPress={() => setPhoto(place.image)}>
                    <Image source={{ uri: place.image }} style={styles.placeThumb} />
                  </TouchableOpacity>

                  <View style={styles.placeMainInfo}>
                    <View style={styles.placeHeaderLine}>
                      <Text style={[styles.placeIdTag, { color: theme.primaryLight }]}>
                        #{place.id}
                      </Text>
                      <View
                        style={[
                          styles.areaBadgeSmall,
                          {
                            backgroundColor:
                              place.area === 'danang' ? theme.blueLight : theme.amberLight,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.areaBadgeSmallText,
                            {
                              color:
                                place.area === 'danang'
                                  ? theme.primaryLight
                                  : theme.secondary,
                            },
                          ]}
                        >
                          {place.area === 'danang' ? 'Đà Nẵng' : 'Hội An'}
                        </Text>
                      </View>
                    </View>

                    <Text style={[styles.placeTitle, { color: theme.text }]} numberOfLines={1}>
                      {place.name}
                    </Text>
                    <Text style={[styles.placeSub, { color: theme.textMuted }]} numberOfLines={1}>
                      {place.type} • {formatCurrency(place.avg_cost)}
                    </Text>
                    <Text style={[styles.placeCoords, { color: theme.textSub }]}>
                      Tọa độ: {place.lat.toFixed(4)}, {place.lng.toFixed(4)}
                    </Text>

                    {/* AI Status Toggle & Actions */}
                    <View style={[styles.placeActionRow, { borderTopColor: theme.border }]}>
                      <View style={styles.aiToggleWrap}>
                        <Switch
                          value={place.is_active}
                          onValueChange={() => { void runAction(() => togglePlaceActive(place), 'Đã cập nhật hiển thị.'); }}
                          trackColor={{ false: theme.border, true: theme.emerald }}
                          thumbColor="#fff"
                        />
                        <Text
                          style={[
                            styles.aiToggleText,
                            {
                              color: place.is_active ? theme.emerald : theme.textSub,
                            },
                          ]}
                        >
                          {place.is_active ? 'Cho phép AI chọn' : 'Ẩn khỏi AI'}
                        </Text>
                      </View>

                      <View style={styles.btnActionGroup}>
                        <TouchableOpacity
                          style={[styles.smallActionBtn, { backgroundColor: theme.blueLight }]}
                          onPress={() => openEditModal(place)}
                        >
                          <Ionicons name="pencil" size={13} color={theme.primaryLight} />
                          <Text style={[styles.smallActionText, { color: theme.primaryLight }]}>
                            Sửa
                          </Text>
                        </TouchableOpacity>

                        {place.is_active && <TouchableOpacity
                          style={[styles.smallActionBtn, { backgroundColor: theme.roseLight }]}
                          onPress={() => handleDeletePlace(place)}
                        >
                          <Ionicons name="eye-off-outline" size={13} color={theme.rose} />
                          <Text style={[styles.smallActionText, { color: theme.rose }]}>
                            Ẩn
                          </Text>
                        </TouchableOpacity>}
                      </View>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* ========================================================= */}
        {/* TAB 2: QUẢN LÝ NGƯỜI DÙNG (USERS LOCK / UNLOCK) */}
        {/* ========================================================= */}
        {activeTab === 'users' && (
          <View>
            <View style={styles.metricsRow}>
              <View
                style={[
                  styles.metricCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: theme.textSub }]}>Tổng tài khoản</Text>
                <Text style={[styles.metricVal, { color: theme.text }]}>{(counts.all ?? 0)}</Text>
                <Text style={[styles.metricSub, { color: theme.textMuted }]}>
                  {counts.admins ?? 0} Admin • {(counts.all ?? 0) - (counts.admins ?? 0)} Khách
                </Text>
              </View>

              <View
                style={[
                  styles.metricCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: theme.textSub }]}>Đang hoạt động</Text>
                <Text style={[styles.metricVal, { color: theme.emerald }]}>
                  {(counts.all ?? 0) - lockedUsersCount}
                </Text>
                <Text style={[styles.metricSub, { color: theme.emerald }]}>Bình thường</Text>
              </View>

              <View
                style={[
                  styles.metricCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: theme.textSub }]}>Bị khóa</Text>
                <Text style={[styles.metricVal, { color: theme.rose }]}>
                  {lockedUsersCount}
                </Text>
                <Text style={[styles.metricSub, { color: theme.rose }]}>Đã hạn chế</Text>
              </View>
            </View>

            <View style={[styles.filterCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <TextInput ref={searchRef} maxLength={200} placeholder="Tìm tên hoặc email" placeholderTextColor={theme.textSub}
                style={[styles.formInput, { color: theme.text, borderColor: theme.border }]}
                value={userQuery} onChangeText={v => { setUserQuery(v); setPage(1); }} />
              <View style={styles.headerActionsRow}>
                {(['all', 'active', 'locked'] as const).map((key, i) => (
                  <TouchableOpacity key={key} onPress={() => { setAccountFilter(key); setPage(1); }}
                    style={[styles.smallActionBtn, { backgroundColor: accountFilter === key ? theme.primary : theme.bg }]}>
                    <Text style={{ fontSize: 12, color: accountFilter === key ? 'white' : theme.text }}>{['Tất cả', 'Hoạt động', 'Đã khóa'][i]}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <View style={styles.usersList}>
              {!isLoading && !error && !size && <AdminEmpty title="Không tìm thấy tài khoản." search />}
              {accounts.map((u) => (
                <View
                  key={u.id}
                  style={[
                    styles.userCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <View style={[styles.userAvatar, { backgroundColor: theme.primary }]}>
                    <Ionicons
                      name={u.role === 'admin' ? 'shield' : 'person'}
                      size={18}
                      color="#fff"
                    />
                  </View>

                  <View style={styles.userInfo}>
                    <View style={styles.userNameLine}>
                      <Text style={[styles.userNameText, { color: theme.text }]}>
                        {u.name}
                      </Text>
                      <View
                        style={[
                          styles.roleBadge,
                          {
                            backgroundColor:
                              u.role === 'admin' ? theme.roseLight : theme.blueLight,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.roleBadgeText,
                            { color: u.role === 'admin' ? theme.rose : theme.primaryLight },
                          ]}
                        >
                          {u.role.toUpperCase()}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.userEmailText, { color: theme.textMuted }]}>
                      {u.email}
                    </Text>
                    <Text style={[styles.userCreatedText, { color: theme.textSub }]}>
                      Ngày tạo: {new Date(u.created_at).toLocaleDateString('vi-VN')}
                    </Text>
                  </View>

                  {u.role !== 'admin' && (
                    <TouchableOpacity
                      style={[
                        styles.lockBtn,
                        {
                          backgroundColor: u.is_locked ? theme.emeraldLight : theme.roseLight,
                          borderColor: u.is_locked ? theme.emerald : theme.rose,
                        },
                      ]}
                      onPress={() => {
                        const action = u.is_locked ? 'Mở khóa' : 'Khóa';
                        confirm(action + ' tài khoản', action + ' tài khoản ' + u.email + '?', [
                          { text: 'Hủy', style: 'cancel' },
                          { text: action, style: u.is_locked ? 'default' : 'destructive',
                            onPress: () => runAction(() => toggleUserLock(u), 'Đã ' + action.toLowerCase() + ' tài khoản.') },
                        ]);
                      }}
                    >
                      <Ionicons
                        name={u.is_locked ? 'lock-open-outline' : 'lock-closed-outline'}
                        size={14}
                        color={u.is_locked ? theme.emerald : theme.rose}
                      />
                      <Text
                        style={[
                          styles.lockBtnText,
                          { color: u.is_locked ? theme.emerald : theme.rose },
                        ]}
                      >
                        {u.is_locked ? 'Mở khóa' : 'Khóa'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </View>
          </View>
        )}

        {/* ========================================================= */}
        {/* TAB 3: TRUNG TÂM KIỂM DUYỆT CỘNG ĐỒNG (MODERATION) */}
        {/* ========================================================= */}
        {activeTab === 'reviews' && (
          <View style={{ gap: 10 }}>
            {/* SUB-TABS KIỂM DUYỆT */}
            <View
              style={{
                flexDirection: 'row',
                backgroundColor: theme.surface,
                borderRadius: 12,
                padding: 4,
                gap: 6,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              {[
                {
                  id: 'reviews' as const,
                  label: `Đánh giá (${inbox.reviews})`,
                  icon: 'star-outline',
                },
                {
                  id: 'suggestions' as const,
                  label: `Đề xuất (${inbox.suggestions})`,
                  icon: 'bulb-outline',
                },
                {
                  id: 'reports' as const,
                  label: `Báo cáo (${inbox.reports})`,
                  icon: 'alert-circle-outline',
                },
              ].map((sub) => {
                const isSelected = moderationTab === sub.id;
                return (
                  <TouchableOpacity
                    key={sub.id}
                    onPress={() => { setModerationTab(sub.id); setPage(1); }}
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      paddingVertical: 8,
                      paddingHorizontal: 4,
                      borderRadius: 8,
                      backgroundColor: isSelected ? theme.primary : 'transparent',
                      gap: 4,
                    }}
                  >
                    <Ionicons
                      name={sub.icon as any}
                      size={13}
                      color={isSelected ? '#fff' : theme.textMuted}
                    />
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: '700',
                        color: isSelected ? '#fff' : theme.textMuted,
                      }}
                      numberOfLines={1}
                    >
                      {sub.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.headerActionsRow}>
              {['Chờ xử lý', 'Đã xử lý'].map((label, i) => (
                <TouchableOpacity key={label} onPress={() => { setHistory(i === 1); setPage(1); }}
                  style={[styles.smallActionBtn, { backgroundColor: history === (i === 1) ? theme.primary : theme.surface }]}>
                  <Text style={{ color: history === (i === 1) ? '#fff' : theme.text, fontWeight: '600' }}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {/* SUB-TAB 1: ĐÁNH GIÁ NGƯỜI DÙNG */}
            {moderationTab === 'reviews' && (
              <>
                <View
                  style={[
                    styles.promptInspectorCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.promptTitle, { color: theme.text }]}>
                    Chờ duyệt: {inbox.reviews} • Đang lọc: {size}
                  </Text>
                  <Text style={[styles.promptDesc, { color: theme.textMuted, marginBottom: 0 }]}>
                    Chỉ đánh giá đã duyệt mới hiển thị cho du khách. Xóa các nội dung spam hoặc vi phạm.
                  </Text>
                </View>

                {!isLoading && !error && queueReviews.length === 0 && (
                  <AdminEmpty title={history ? 'Chưa có nội dung đã xử lý.' : 'Không còn nội dung chờ xử lý.'} />
                )}

                {queueReviews.map((r) => {
                  const place = r.place;
                  const statusColor =
                    r.status === 'approved'
                      ? theme.emerald
                      : r.status === 'pending'
                      ? theme.amber
                      : theme.rose;
                  return (
                    <View
                      key={r.id}
                      style={[
                        styles.userCard,
                        {
                          backgroundColor: theme.surface,
                          borderColor: theme.border,
                          flexDirection: 'column',
                          alignItems: 'stretch',
                          gap: 6,
                        },
                      ]}
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <Text
                          style={[styles.userNameText, { color: theme.text }]}
                          numberOfLines={1}
                        >
                          {r.user_name} • {'★'.repeat(r.rating)}
                        </Text>
                        <Text style={{ fontSize: 9, fontWeight: '800', color: statusColor }}>
                          {r.status === 'approved'
                            ? 'ĐÃ DUYỆT'
                            : r.status === 'pending'
                            ? 'CHỜ DUYỆT'
                            : 'TỪ CHỐI'}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 10, color: theme.textSub }}>
                        {place?.name ?? r.place_id} • {new Date(r.created_at).toLocaleDateString('vi-VN')}
                      </Text>
                      <Text style={{ fontSize: 12, color: theme.textMuted, lineHeight: 18 }}>
                        {r.content}
                      </Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                        {r.status !== 'approved' && (
                          <TouchableOpacity
                            style={[styles.smallActionBtn, { backgroundColor: theme.emeraldLight }]}
                            onPress={() => runAction(() => setReviewStatus(r.id, 'approved'), 'Đã duyệt đánh giá.')}
                          >
                            <Ionicons name="checkmark" size={13} color={theme.emerald} />
                            <Text style={[styles.smallActionText, { color: theme.emerald }]}>
                              Duyệt
                            </Text>
                          </TouchableOpacity>
                        )}
                        {r.status !== 'rejected' && (
                          <TouchableOpacity
                            style={[styles.smallActionBtn, { backgroundColor: theme.amberLight }]}
                            onPress={() => setDialog({ title: 'Từ chối đánh giá', message: r.content, label: 'Từ chối', reason: true, destructive: true,
                              accept: reason => runAction(() => setReviewStatus(r.id, 'rejected', reason), 'Đã từ chối đánh giá.') })}
                          >
                            <Ionicons name="close" size={13} color={theme.amber} />
                            <Text style={[styles.smallActionText, { color: theme.amber }]}>
                              Từ chối
                            </Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          style={[styles.smallActionBtn, { backgroundColor: theme.roseLight }]}
                          onPress={() =>
                            confirm('Xóa đánh giá', 'Xóa vĩnh viễn đánh giá này?', [
                              { text: 'Hủy', style: 'cancel' },
                              {
                                text: 'Xóa',
                                style: 'destructive',
                                onPress: () => runAction(() => deleteReview(r.id), 'Đã xóa đánh giá.'),
                              },
                            ])
                          }
                        >
                          <Ionicons name="trash-outline" size={13} color={theme.rose} />
                          <Text style={[styles.smallActionText, { color: theme.rose }]}>Xóa</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </>
            )}

            {/* SUB-TAB 2: ĐỀ XUẤT ĐỊA ĐIỂM TỪ NGƯỜI DÙNG */}
            {moderationTab === 'suggestions' && (
              <>
                <View
                  style={[
                    styles.promptInspectorCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.promptTitle, { color: theme.text }]}>
                    Chờ duyệt: {inbox.suggestions} • Đang lọc: {size}
                  </Text>
                  <Text style={[styles.promptDesc, { color: theme.textMuted, marginBottom: 0 }]}>
                    Khi duyệt, địa điểm sẽ được tự động thêm vào danh sách ở trạng thái Tạm ẩn để Admin kiểm tra và bổ sung thông tin trước khi mở cho AI lập lịch.
                  </Text>
                </View>

                {!isLoading && !error && queueSuggestions.length === 0 && (
                  <AdminEmpty title={history ? 'Chưa có đề xuất đã xử lý.' : 'Không còn đề xuất chờ duyệt.'} />
                )}

                {queueSuggestions.map((s) => {
                  const statusColor =
                    s.status === 'approved'
                      ? theme.emerald
                      : s.status === 'pending'
                      ? theme.amber
                      : theme.rose;
                  return (
                    <View
                      key={s.id}
                      style={[
                        styles.userCard,
                        {
                          backgroundColor: theme.surface,
                          borderColor: theme.border,
                          flexDirection: 'column',
                          alignItems: 'stretch',
                          gap: 6,
                        },
                      ]}
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                          <Text
                            style={[styles.userNameText, { color: theme.text, fontSize: 13 }]}
                            numberOfLines={1}
                          >
                            {s.name}
                          </Text>
                          <View
                            style={{
                              backgroundColor: s.area === 'danang' ? theme.blueLight : theme.amberLight,
                              paddingHorizontal: 6,
                              paddingVertical: 1,
                              borderRadius: 4,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 9,
                                fontWeight: '700',
                                color: s.area === 'danang' ? theme.primaryLight : theme.secondary,
                              }}
                            >
                              {s.area === 'danang' ? 'Đà Nẵng' : 'Hội An'}
                            </Text>
                          </View>
                        </View>
                        <Text style={{ fontSize: 9, fontWeight: '800', color: statusColor }}>
                          {s.status === 'approved'
                            ? 'ĐÃ DUYỆT'
                            : s.status === 'pending'
                            ? 'CHỜ DUYỆT'
                            : 'TỪ CHỐI'}
                        </Text>
                      </View>

                      <Text style={{ fontSize: 10, color: theme.textSub }}>
                        Người gửi: <Text style={{ color: theme.text, fontWeight: '600' }}>{s.user_name}</Text> • Ngày gửi: {new Date(s.created_at).toLocaleDateString('vi-VN')}
                      </Text>

                      {s.lat && s.lng && (
                        <Text style={{ fontSize: 10, color: theme.primaryLight }}>
                          📍 Tọa độ GPS: {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                        </Text>
                      )}

                      {s.image ? (
                        <View
                          style={{
                            borderRadius: 10,
                            overflow: 'hidden',
                            borderWidth: 1,
                            borderColor: theme.border,
                            backgroundColor: theme.bg,
                          }}
                        >
                          <AdminImage uri={s.image} open={setPhoto} />
                          <View
                            style={{
                              position: 'absolute',
                              top: 6,
                              left: 6,
                              backgroundColor: 'rgba(15,23,42,0.75)',
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderRadius: 6,
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <Ionicons name="camera" size={11} color="#fff" />
                            <Text style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>
                              Ảnh thật người dùng gửi
                            </Text>
                          </View>
                        </View>
                      ) : null}

                      <View
                        style={{
                          backgroundColor: theme.bg,
                          padding: 8,
                          borderRadius: 8,
                          borderWidth: 1,
                          borderColor: theme.border,
                        }}
                      >
                        <Text style={{ fontSize: 10, color: theme.textSub, marginBottom: 2, fontWeight: '600' }}>
                          Lý do đề xuất / Điểm đặc sắc:
                        </Text>
                        <Text style={{ fontSize: 11, color: theme.text, lineHeight: 16 }}>
                          {s.note || 'Không có ghi chú thêm.'}
                        </Text>
                      </View>

                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                        {s.status !== 'approved' && (
                          <TouchableOpacity
                            style={[styles.smallActionBtn, { backgroundColor: theme.emeraldLight }]}
                            onPress={() => runAction(() => approveSuggestion(s.id), 'Đã duyệt và thêm địa điểm ở trạng thái ẩn.')}
                          >
                            <Ionicons name="checkmark-done" size={13} color={theme.emerald} />
                            <Text style={[styles.smallActionText, { color: theme.emerald }]}>
                              Duyệt đề xuất
                            </Text>
                          </TouchableOpacity>
                        )}
                        {s.status === 'pending' && (
                          <TouchableOpacity
                            style={[styles.smallActionBtn, { backgroundColor: theme.amberLight }]}
                            onPress={() => setDialog({ title: 'Từ chối đề xuất', message: s.name, label: 'Từ chối', reason: true, destructive: true,
                              accept: reason => runAction(() => rejectSuggestion(s.id, reason), 'Đã từ chối đề xuất.') })}
                          >
                            <Ionicons name="close" size={13} color={theme.amber} />
                            <Text style={[styles.smallActionText, { color: theme.amber }]}>
                              Từ chối
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  );
                })}
              </>
            )}

            {/* SUB-TAB 3: BÁO CÁO QUÁN ĐÓNG CỬA */}
            {moderationTab === 'reports' && (
              <>
                <View
                  style={[
                    styles.promptInspectorCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.promptTitle, { color: theme.text }]}>
                    Chờ xử lý: {inbox.reports} • Đang lọc: {size}
                  </Text>
                  <Text style={[styles.promptDesc, { color: theme.textMuted, marginBottom: 0 }]}>
                    Báo cáo từ du khách về quán đã ngừng hoạt động hoặc đổi địa điểm. Khi xác nhận, quán sẽ tự động bị tắt khỏi danh sách AI chọn.
                  </Text>
                </View>

                {!isLoading && !error && queueReports.length === 0 && (
                  <AdminEmpty title={history ? 'Chưa có nội dung đã xử lý.' : 'Không còn nội dung chờ xử lý.'} />
                )}

                {queueReports.map((rp) => {
                  const place = rp.place;
                  const isClosed = rp.status === 'closed_confirmed';
                  const isDismissed = rp.status === 'dismissed';
                  const statusColor = isClosed
                    ? theme.rose
                    : isDismissed
                    ? theme.textSub
                    : theme.amber;

                  return (
                    <View
                      key={rp.id}
                      style={[
                        styles.userCard,
                        {
                          backgroundColor: theme.surface,
                          borderColor: theme.border,
                          flexDirection: 'column',
                          alignItems: 'stretch',
                          gap: 6,
                        },
                      ]}
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <Text
                          style={[styles.userNameText, { color: theme.text, fontSize: 13 }]}
                          numberOfLines={1}
                        >
                          {place?.name ?? rp.place_id}
                        </Text>
                        <Text style={{ fontSize: 9, fontWeight: '800', color: statusColor }}>
                          {isClosed
                            ? 'ĐÃ ĐÓNG CỬA (ẨN AI)'
                            : isDismissed
                            ? 'ĐÃ BÁC BỎ'
                            : 'CHỜ XÁC NHẬN'}
                        </Text>
                      </View>

                      <Text style={{ fontSize: 10, color: theme.textSub }}>
                        Người báo: <Text style={{ color: theme.text, fontWeight: '600' }}>{rp.user_name}</Text> • Ngày gửi: {new Date(rp.created_at).toLocaleDateString('vi-VN')}
                      </Text>

                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          backgroundColor: theme.bg,
                          padding: 8,
                          borderRadius: 8,
                        }}
                      >
                        <Ionicons
                          name={place?.is_active ? 'checkmark-circle' : 'close-circle'}
                          size={14}
                          color={place?.is_active ? theme.emerald : theme.rose}
                        />
                        <Text style={{ fontSize: 10, color: theme.textMuted }}>
                          Trạng thái hiện tại: {place?.is_active ? 'Đang bật cho AI chọn' : 'Đang tạm ẩn'}
                        </Text>
                      </View>

                      {rp.status === 'open' && (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                          <TouchableOpacity
                            style={[styles.smallActionBtn, { backgroundColor: theme.roseLight }]}
                            onPress={() => confirm('Xác nhận đóng cửa', 'Ẩn ' + (place?.name ?? 'địa điểm này') + ' khỏi danh sách và lịch trình AI?', [
                              { text: 'Hủy', style: 'cancel' },
                              { text: 'Xác nhận', style: 'destructive', onPress: () => runAction(() => resolveReport(rp.id, true), 'Đã xác nhận đóng cửa.') },
                            ])}
                          >
                            <Ionicons name="trash-bin-outline" size={13} color={theme.rose} />
                            <Text style={[styles.smallActionText, { color: theme.rose }]}>
                              Xác nhận đóng
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={[styles.smallActionBtn, { backgroundColor: theme.blueLight }]}
                            onPress={() => runAction(() => resolveReport(rp.id, false), 'Đã bác bỏ báo cáo.')}
                          >
                            <Ionicons name="checkmark-circle-outline" size={13} color={theme.primaryLight} />
                            <Text style={[styles.smallActionText, { color: theme.primaryLight }]}>
                              Bác bỏ
                            </Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  );
                })}
              </>
            )}
          </View>
        )}

        {activeTab === 'overview' && (
          <>
          <AdminOverview inbox={inboxReady && !inboxError ? inbox : undefined} openQueue={selectQueue} />
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: showPrompt }}
            onPress={async () => {
              if (showPrompt) return setShowPrompt(false);
              try { setExamplePlaces(await apiRequest<MapPoint[]>('/admin/map')); setShowPrompt(true); }
              catch (e) { showError(e); }
            }} style={[styles.headerActionsRow, { paddingVertical: 18 }]}>
            <Ionicons name={showPrompt ? 'chevron-up' : 'chevron-down'} size={16} color={theme.primaryLight} />
            <Text style={{ color: theme.primaryLight, fontWeight: '700' }}>Xem cấu trúc prompt mẫu</Text>
          </TouchableOpacity>
          {showPrompt && (
            <View
              style={[
                styles.promptInspectorCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.promptHeader}>
                <Ionicons name="code-slash" size={16} color={theme.accent} />
                <Text style={[styles.promptTitle, { color: theme.text }]}>
                  Cấu trúc Prompt Mẫu (Backend Injection)
                </Text>
              </View>
              <Text style={[styles.promptDesc, { color: theme.textMuted }]}>
                Backend chỉ nhúng danh sách {examplePlaces.filter(p => p.is_active).length} địa điểm có `is_active: true` vào
                prompt để chống AI bịa điểm.
              </Text>

              <View style={[styles.codeBox, { backgroundColor: theme.bg }]}>
                <Text style={[styles.codeText, { color: theme.primaryLight }]}>
                  {`Bạn là hướng dẫn viên du lịch Đà Nẵng - Hội An.
Chỉ được chọn địa điểm trong danh sách dưới đây (dùng đúng id).
Yêu cầu: {{days}} ngày, {{people}} người, sở thích: {{interests}}, ngân sách: {{budget}}đ.
Mỗi ngày 4-5 điểm, sắp xếp theo vị trí gần nhau, có giờ cụ thể.
Chỉ trả về JSON theo mẫu:
{"days":[{"day":1,"items":[{"place_id":"p12","time":"07:30","note":"...","est_cost":50000}]}]}

Danh sách địa điểm active: [
  ${examplePlaces
    .filter((p) => p.is_active)
    .slice(0, 3)
    .map((p) => `{id:"${p.id}", name:"${p.name}", area:"${p.area}"}`)
    .join(',\n  ')}
  ... và ${Math.max(0, examplePlaces.filter(p => p.is_active).length - 3)} địa điểm khác
]`}
                </Text>
              </View>
            </View>
          )}
          </>
        )}
        {activeTab !== 'overview' && <PageControls page={currentPage} pages={pageCount} change={goPage} />}
        </FadeInView>
      </ScrollView>
      </View>
      {dialog && <AdminDialog dialog={dialog} close={() => setDialog(null)} />}
      {inboxOpen && <InboxMenu inbox={inbox} failed={inboxError} retry={refresh} close={() => setInboxOpen(false)} select={selectQueue} />}
      {busy && <View style={styles.busy}><ActivityIndicator color="#fff" /><Text style={styles.feedbackText}>Đang xử lý…</Text></View>}
      {notice && (
        <View pointerEvents="none" style={styles.toast}>
          <FadeInView duration={200} slideOffset={-16} style={[styles.feedback, { backgroundColor: notice.failed ? '#AA243F' : '#096650' }]}>
            <Ionicons name={notice.failed ? 'alert-circle' : 'checkmark-circle'} color="white" size={22} />
            <Text accessibilityLiveRegion="polite" style={styles.feedbackText}>{notice.message}</Text>
          </FadeInView>
        </View>
      )}

      {/* ========================================================= */}
      {/* MODAL THÊM / SỬA ĐỊA ĐIỂM */}
      {/* ========================================================= */}
      <Modal visible={isPlaceModalOpen} transparent animationType="fade" onRequestClose={() => { if (!saving) setIsPlaceModalOpen(false); }}>
        <View style={styles.modalOverlay}>
          {isPlaceModalOpen && <FormSheet>
            <View style={[styles.modalSheetHeader, { borderBottomColor: theme.border }]}>
              <Text style={[styles.modalSheetTitle, { color: theme.text }]}>
                {editingPlaceId ? 'Chỉnh Sửa Địa Điểm' : 'Thêm Địa Điểm Mới'}
              </Text>
              <TouchableOpacity
                disabled={saving} onPress={() => setIsPlaceModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalFormContent} keyboardShouldPersistTaps="handled">
              <Text style={[styles.groupTitle, { color: theme.primaryLight }]}>01 · Thông tin cơ bản</Text>
              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: theme.textMuted }]}>
                  Tên địa điểm (*)
                </Text>
                <TextInput
                  style={[
                    styles.formInput,
                    { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
                  ]}
                  placeholder="VD: Cơm Gà Bà Buội"
                  placeholderTextColor={theme.textSub}
                  value={formName}
                  onChangeText={setFormName}
                />
              </View>

              <Text style={[styles.formLabel, { color: theme.textMuted }]}>Loại địa điểm</Text>
              <TextInput accessibilityLabel="Loại địa điểm" placeholder="Loại địa điểm" placeholderTextColor={theme.textSub}
                value={formType} onChangeText={setFormType} style={[styles.formInput, { color: theme.text, borderColor: theme.border }]} />
              <Text style={[styles.groupTitle, { color: theme.primaryLight }]}>02 · Hình ảnh</Text>
              {/* ẢNH ĐỊA ĐIỂM: XEM TRƯỚC + CHỌN FILE TỪ MÁY + LINK URL + ẢNH MẪU */}
              <View style={styles.formGroup}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>
                    JPG, PNG, WebP · 3 MB
                  </Text>
                  <TouchableOpacity
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      backgroundColor: theme.blueLight,
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 8,
                    }}
                    onPress={handlePickLocalImage}
                  >
                    <Ionicons name="cloud-upload-outline" size={12} color={theme.primaryLight} />
                    <Text style={{ fontSize: 10, fontWeight: '700', color: theme.primaryLight }}>
                      Chọn ảnh từ máy
                    </Text>
                  </TouchableOpacity>
                </View>

                <DropZone onFile={readPhoto} />
                {formImage.trim().length > 0 && (
                  <View
                    style={{
                      height: 130,
                      borderRadius: 12,
                      overflow: 'hidden',
                      borderWidth: 1,
                      borderColor: theme.border,
                      backgroundColor: theme.bg,
                      marginTop: 4,
                    }}
                  >
                    <Image
                      source={{ uri: formImage.trim() }}
                      style={{ width: '100%', height: '100%' }}
                      resizeMode="cover"
                    />
                  </View>
                )}

                <TextInput
                  style={[
                    styles.formInput,
                    { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text, marginTop: 4 },
                  ]}
                  placeholder="Dán link ảnh https://..."
                  placeholderTextColor={theme.textSub}
                  value={formImage.startsWith('data:') ? '' : formImage}
                  onChangeText={setFormImage}
                  autoCapitalize="none"
                />

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6, marginTop: 4 }}
                >
                  {PRESET_IMAGES.map((preset) => (
                    <TouchableOpacity
                      key={preset.label}
                      style={{
                        paddingHorizontal: 9,
                        paddingVertical: 5,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: formImage === preset.url ? theme.primary : theme.border,
                        backgroundColor: formImage === preset.url ? theme.blueLight : theme.bg,
                      }}
                      onPress={() => setFormImage(preset.url)}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: '700',
                          color: formImage === preset.url ? theme.primaryLight : theme.textMuted,
                        }}
                      >
                        {preset.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              <Text style={[styles.groupTitle, { color: theme.primaryLight }]}>03 · Vị trí và danh mục</Text>
              <View style={styles.formRow}>
                <View style={styles.formCol}>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>Khu vực</Text>
                  <View style={styles.selectorRow}>
                    <TouchableOpacity
                      style={[
                        styles.selectorBtn,
                        { backgroundColor: theme.bg, borderColor: theme.border },
                        formArea === 'danang' && { backgroundColor: theme.primary },
                      ]}
                      onPress={() => setFormArea('danang')}
                    >
                      <Text
                        style={[
                          styles.selectorBtnText,
                          { color: formArea === 'danang' ? '#fff' : theme.textMuted },
                        ]}
                      >
                        Đà Nẵng
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.selectorBtn,
                        { backgroundColor: theme.bg, borderColor: theme.border },
                        formArea === 'hoian' && { backgroundColor: theme.secondary },
                      ]}
                      onPress={() => setFormArea('hoian')}
                    >
                      <Text
                        style={[
                          styles.selectorBtnText,
                          { color: formArea === 'hoian' ? '#fff' : theme.textMuted },
                        ]}
                      >
                        Hội An
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.formCol}>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>Danh mục</Text>
                  <CategorySelect value={formCategory} change={value => {
                    setFormCategory(value);
                    if (!editingPlaceId) setFormType({ all: '', food: 'Quán ăn', beach: 'Bãi biển', checkin: 'Điểm check-in', culture: 'Văn hóa', cafe: 'Cà phê' }[value]);
                  }} />
                </View>
              </View>

              <View style={styles.formRow}>
                <View style={styles.formCol}>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>Vĩ độ (Lat)</Text>
                  <TextInput
                    style={[
                      styles.formInput,
                      { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
                    ]}
                    value={formLat}
                    onChangeText={setFormLat}
                    keyboardType="numeric"
                  />
                </View>
                <View style={styles.formCol}>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>Kinh độ (Lng)</Text>
                  <TextInput
                    style={[
                      styles.formInput,
                      { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
                    ]}
                    value={formLng}
                    onChangeText={setFormLng}
                    keyboardType="numeric"
                  />
                </View>
              </View>

              <AdminMap initial={[Number(formLat), Number(formLng)]} pick={(lat, lng) => { setFormLat(lat); setFormLng(lng); }} />
              <Text style={[styles.groupTitle, { color: theme.primaryLight }]}>04 · Chi phí và mô tả</Text>
              <View style={styles.formRow}>
                <View style={styles.formCol}>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>Giá TB (VNĐ)</Text>
                  <TextInput
                    style={[
                      styles.formInput,
                      { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
                    ]}
                    value={formCost}
                    onChangeText={setFormCost}
                    keyboardType="numeric"
                  />
                </View>
                <View style={styles.formCol}>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>Giờ mở cửa</Text>
                  <TextInput
                    style={[
                      styles.formInput,
                      { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
                    ]}
                    value={formHours}
                    onChangeText={setFormHours}
                  />
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: theme.textMuted }]}>Mô tả</Text>
                <TextInput
                  style={[
                    styles.formInputMultiline,
                    { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
                  ]}
                  value={formDesc}
                  onChangeText={setFormDesc}
                  multiline
                  numberOfLines={3}
                  placeholder="Mô tả ngắn gọn về địa điểm..."
                  placeholderTextColor={theme.textSub}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={[styles.formLabel, { color: theme.textMuted }]}>Tags (phân cách bằng dấu phẩy)</Text>
                <TextInput
                  style={[
                    styles.formInput,
                    { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
                  ]}
                  value={formTags}
                  onChangeText={setFormTags}
                  placeholder="ẩm thực, đặc sản, sống ảo"
                  placeholderTextColor={theme.textSub}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={[styles.formLabel,{color:theme.textMuted}]}>Thời tiết phù hợp</Text>
                <Chips choices={Object.values(weatherLabels)} active={[weatherLabels[weather]]} pick={label=>setWeather((Object.keys(weatherLabels) as (keyof typeof weatherLabels)[]).find(k=>weatherLabels[k]===label)!)} />
                <Text style={[styles.formLabel,{color:theme.textMuted}]}>Mùa phù hợp · bỏ trống nếu quanh năm</Text>
                <Chips choices={Object.values(seasonLabels)} active={seasons.map(k=>seasonLabels[k])} pick={label=>{
                  const k = (Object.keys(seasonLabels) as (keyof typeof seasonLabels)[]).find(v=>seasonLabels[v]===label)!;
                  setSeasons(prev=>prev.includes(k)?prev.filter(v=>v!==k):[...prev,k]);
                }} />
                <Text style={[styles.formLabel,{color:theme.textMuted}]}>Sự kiện (phân cách bằng dấu phẩy)</Text>
                <Chips choices={MOCK_TRAVEL_EVENTS.map(e=>e.title)} active={MOCK_TRAVEL_EVENTS.filter(e=>events.split(',').map(x=>x.trim()).includes(e.id)).map(e=>e.title)} pick={label=>{
                  const id=MOCK_TRAVEL_EVENTS.find(e=>e.title===label)!.id;
                  const ids=events.split(',').map(x=>x.trim()).filter(Boolean);
                  setEvents((ids.includes(id)?ids.filter(v=>v!==id):[...ids,id]).join(', '));
                }} />
                <TextInput value={events} onChangeText={setEvents} style={[styles.formInput,{backgroundColor:theme.bg,color:theme.text,borderColor:theme.border}]} />
              </View>
              <TouchableOpacity
                style={[styles.savePlaceBtn, { backgroundColor: theme.primary }]}
                disabled={saving}
                    onPress={handleSavePlace}
                activeOpacity={0.85}
              >
                <Ionicons name="save-outline" size={18} color="#fff" />
                <Text style={styles.savePlaceBtnText}>{upload !== null ? 'Đang tải ảnh ' + upload + '%' : saving ? 'Đang lưu…' : 'Lưu địa điểm'}</Text>
              </TouchableOpacity>
            </ScrollView>
          </FormSheet>}
        </View>
      </Modal>
      <Modal visible={!!photo} transparent animationType="fade" onRequestClose={() => setPhoto('')}>
        <TouchableOpacity accessibilityLabel="Đóng ảnh" style={styles.photoBackdrop} onPress={() => setPhoto('')}>
          {!!photo && <Image source={{ uri: photo }} style={{ width: '100%', height: '85%' }} resizeMode="contain" />}
          <Ionicons name="close-circle" size={36} color="white" />
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, minWidth: 0 },
  wideHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 0 },
  busy: { ...StyleSheet.absoluteFill, backgroundColor: '#0F172A99', alignItems: 'center', justifyContent: 'center', gap: 10 },
  toast: { position: 'absolute', top: 14, left: 16, right: 16, alignItems: 'center' },
  feedback: { flexDirection: 'row', padding: 14, borderRadius: 14, gap: 10, alignItems: 'center', maxWidth: 520 },
  feedbackText: { color: 'white', fontWeight: '700', flexShrink: 1 },
  tableRow: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 14, borderBottomWidth: 1 },
  tableName: { flex: 1, minWidth: 0 },
  groupTitle: { fontSize: 15, fontWeight: '800', marginTop: 8 },
  header: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  headerTop: {
    gap: 10,
    marginBottom: 12,
  },
  headerActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: { fontSize: 20, fontWeight: '800' },
  headerSub: { fontSize: 12, marginTop: 1 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    gap: 4,
  },
  addBtnText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  previewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  previewBtnText: { fontSize: 11, fontWeight: '700' },
  logoutAdminBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  logoutAdminBtnText: { fontSize: 11, fontWeight: '700' },
  subTabsWrap: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 3,
    gap: 4,
  },
  subTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 9,
    gap: 5,
  },
  subTabBtnText: { fontSize: 11, fontWeight: '700' },
  scrollContent: { padding: 14, paddingBottom: 30 },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  metricCard: {
    flex: 1,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  metricLabel: { fontSize: 11, fontWeight: '600', marginBottom: 2 },
  metricVal: { fontSize: 18, fontWeight: '800' },
  metricSub: { fontSize: 10, marginTop: 2, fontWeight: '600' },
  filterCard: {
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
    gap: 8,
  },
  searchInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 36,
    gap: 6,
  },
  searchInput: { flex: 1, fontSize: 11 },
  filterPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 6,
  },
  pillsGroup: {
    flexDirection: 'row',
    gap: 4,
  },
  filterPill: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  filterPillText: { fontSize: 9, fontWeight: '600' },
  placesList: { gap: 10 },
  adminPlaceCard: {
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    gap: 10,
  },
  placeThumb: {
    width: 68,
    height: 68,
    borderRadius: 12,
  },
  placeMainInfo: { flex: 1 },
  placeHeaderLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  placeIdTag: { fontSize: 10, fontWeight: '800', fontFamily: 'monospace' },
  areaBadgeSmall: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  areaBadgeSmallText: { fontSize: 8, fontWeight: '700' },
  placeTitle: { fontSize: 12, fontWeight: '700', marginTop: 2 },
  placeSub: { fontSize: 10, marginTop: 1 },
  placeCoords: { fontSize: 8, marginTop: 2, fontFamily: 'monospace' },
  placeActionRow: {
    flexWrap: 'wrap', gap: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
  },
  aiToggleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  aiToggleText: { fontSize: 9, fontWeight: '700' },
  btnActionGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  smallActionBtn: {
    minHeight: 34, justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 3,
  },
  smallActionText: { fontSize: 9, fontWeight: '700' },
  usersList: { gap: 8 },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
  },
  userAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userInfo: { flex: 1 },
  userNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  userNameText: { fontSize: 12, fontWeight: '700' },
  roleBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  roleBadgeText: { fontSize: 8, fontWeight: '800' },
  userEmailText: { fontSize: 10, marginTop: 1 },
  userCreatedText: { fontSize: 8, marginTop: 2 },
  lockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    gap: 4,
  },
  lockBtnText: { fontSize: 10, fontWeight: '700' },
  promptInspectorCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  promptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  promptTitle: { fontSize: 12, fontWeight: '700' },
  promptDesc: { fontSize: 10, lineHeight: 14, marginBottom: 10 },
  codeBox: {
    padding: 10,
    borderRadius: 10,
  },
  codeText: {
    fontSize: 9,
    fontFamily: 'monospace',
    lineHeight: 13,
  },
  photoBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#020617F5' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalSheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
  },
  modalSheetTitle: { fontSize: 15, fontWeight: '800' },
  modalCloseBtn: { padding: 4 },
  modalFormContent: { padding: 16, gap: 10 },
  formGroup: { gap: 4 },
  formLabel: { fontSize: 12, fontWeight: '600' },
  formInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 42,
    fontSize: 13,
  },
  formInputMultiline: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    height: 70,
    fontSize: 11,
    textAlignVertical: 'top',
  },
  formRow: { flexDirection: 'row', gap: 10 },
  formCol: { flex: 1, gap: 4 },
  selectorRow: { flexDirection: 'row', gap: 6 },
  selectorBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  selectorBtnText: { fontSize: 10, fontWeight: '700' },
  savePlaceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    gap: 6,
    marginTop: 8,
  },
  savePlaceBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  adminUtilsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.2)',
  },
  adminUtilBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 5,
  },
  adminUtilBtnText: {
    fontSize: 10,
    fontWeight: '700',
  },
});
