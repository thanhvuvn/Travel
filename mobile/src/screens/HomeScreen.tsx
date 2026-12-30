import { useCommunity } from '../context/CommunityContext';
import { Chips, SwipeChoice, TripCountdown, useLocalList } from '../components/DiscoverTools';
import { isOpenAt } from '../utils/scheduleValidator';
import React, { useEffect, useState } from 'react';
import {
  Image,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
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
import { TravelChat } from '../components/TravelChat';
import { FadeInView, ScalePress } from '../components/AnimatedUI';
import { Area, Category, Place, WeatherInfo } from '../types';
import { fetchWeatherAtCoords } from '../services/weatherService';
import { Alert } from '../utils/dialog';
import { roadDistance } from '../utils/roadDistance';
import { formatDistance, useUserLocation } from '../utils/distance';
import { formatCurrency } from '../utils/format';
import { MOCK_TRAVEL_EVENTS } from '../data/mockEvents';
import { MOCK_SPECIALTIES, SpecialtyDish } from '../data/mockSpecialties';
import { MOCK_WEATHER_DATA } from '../data/mockWeather';
import { SuggestPlaceModal } from './SuggestPlaceModal';
import { PlacesMap } from '../components/PlacesMap';
import { GlassWeatherCard } from '../components/GlassWeatherCard';

// Inspired by Uiverse's colored cards (kamehame-ha/chilly-snake-91).
const eventColors = [
  { light: '#FFF1E8', dark: '#39252A', ink: '#A33B15', nightInk: '#FFB690' },
  { light: '#EDEBFF', dark: '#27254B', ink: '#5541B4', nightInk: '#C4B9FF' },
  { light: '#DDF6F2', dark: '#103337', ink: '#006B60', nightInk: '#75E5D2' },
];

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g,'d').trim();
interface HomeScreenProps {
  onOpenItinerary: () => void;
  onNavigateToPlanner: () => void;
  onNavigateToVision?: () => void;
  onOpenPlace: (place: Place) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onOpenItinerary,
  onNavigateToPlanner,
  onNavigateToVision,
  onOpenPlace,
}) => {
  const { unread,entries,read } = useCommunity();
  const { theme } = useTheme();
  const { isVietnamese, t } = useLanguage();
  const { user, openAuthModal } = useAuth();
  const { places, isLoading, error, refreshPlaces } = usePlaces();
  const {
    isFavorite,
    toggleFavorite,
    weatherCondition,
    liveWeather,
    isLiveWeather,
    refreshWeather,
    setActiveVisionSample,
    plan,
    addPlaceToDay,
    sim,
    setSim,
  } = useAppData();

  const [selectedArea, setSelectedArea] = useState<Area | 'all'>('danang');
  const [selectedCategory, setSelectedCategory] = useState<Category>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const history = useLocalList('search');
  const [focused, setFocused] = useState(false);
  const [filters, setFilters] = useState<number[]>([]);
  const [skip, setSkip] = useState(0);
  const remember = (value: string) => {
    if (value.trim()) history.save([value.trim(), ...history.list.filter(x => fold(x) !== fold(value))].slice(0,6));
    setFocused(false);
  };
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [selectedDish, setSelectedDish] = useState<SpecialtyDish | null>(null);
  const { coords: userCoords, isLiveGps, gpsState, refreshLocation } = useUserLocation();
  const [gpsWeather, setGpsWeather] = useState<WeatherInfo | null>(null);

  const activeWeatherArea: Area = selectedArea === 'hoian' ? 'hoian' : 'danang';

  useEffect(() => {
    if (!userCoords) return;
    let mounted = true;
    void fetchWeatherAtCoords(userCoords.lat, userCoords.lng, activeWeatherArea).then((info) => {
      if (mounted && info) {
        setGpsWeather(info);
      }
    });
    return () => {
      mounted = false;
    };
  }, [userCoords, activeWeatherArea]);

  const refreshing = isLoading;
  const handleRefresh = () => {
    void refreshPlaces();
    void refreshWeather();
    refreshLocation();
    if (userCoords) {
      void fetchWeatherAtCoords(userCoords.lat, userCoords.lng, activeWeatherArea).then((info) => {
        if (info) {
          setGpsWeather(info);
        }
      });
    }
  };

  const usingGpsWeather = isLiveGps && Boolean(gpsWeather);
  const currentWeather = usingGpsWeather && gpsWeather
    ? gpsWeather
    : isLiveWeather && liveWeather
    ? liveWeather[activeWeatherArea]
    : MOCK_WEATHER_DATA[activeWeatherArea][weatherCondition];
  const temperature = Math.round(currentWeather.temp) + '°C';
  const shortcuts = [
    {
      key: 'weather',
      icon: currentWeather.condition === 'rainy' ? 'rainy-outline' : currentWeather.condition === 'sunny' ? 'sunny-outline' : 'partly-sunny-outline',
      label: temperature,
      hint: (isVietnamese ? 'Thời tiết ' : 'Weather ') + temperature,
    },
    { key: 'events', icon: 'calendar-outline', label: isVietnamese ? 'Sự kiện' : 'Events', hint: t('home_events_title') },
    { key: 'food', icon: 'restaurant-outline', label: isVietnamese ? 'Đặc sản' : 'Cuisine', hint: t('home_food_title') },
  ] as const;
  const [panel, setPanel] = useState<typeof shortcuts[number]['key'] | null>(null);

  const handleSuggest = () => {
    if (!user) {
      Alert.alert(
        isVietnamese ? 'Cần đăng nhập' : 'Sign in required',
        isVietnamese ? 'Đăng nhập để đề xuất địa điểm mới.' : 'Please sign in to suggest a new place.',
        [
          { text: isVietnamese ? 'Để sau' : 'Later', style: 'cancel' },
          { text: isVietnamese ? 'Đăng nhập' : 'Sign In', onPress: () => openAuthModal('login') },
        ]
      );
      return;
    }
    setSuggestOpen(true);
  };

  const categories: { key: Category; label: string; icon: string }[] = [
    { key: 'all', label: t('home_cat_all'), icon: '🔥' },
    { key: 'food', label: t('home_cat_food'), icon: '🍜' },
    { key: 'beach', label: t('home_cat_beach'), icon: '🏖️' },
    { key: 'checkin', label: t('home_cat_checkin'), icon: '📸' },
    { key: 'culture', label: t('home_cat_culture'), icon: '🏮' },
    { key: 'cafe', label: t('home_cat_cafe'), icon: '☕' },
  ];

  const handleHeart = (placeId: string) => {
    if (!user) {
      Alert.alert(
        isVietnamese ? 'Cần đăng nhập' : 'Sign in required',
        isVietnamese
          ? 'Đăng nhập để lưu địa điểm yêu thích của bạn.'
          : 'Please sign in to save your favorite places.',
        [
          { text: isVietnamese ? 'Để sau' : 'Later', style: 'cancel' },
          { text: isVietnamese ? 'Đăng nhập' : 'Sign In', onPress: () => openAuthModal('login') },
        ]
      );
      return;
    }
    toggleFavorite(placeId);
  };

  const labels = isVietnamese ? ['Đang mở', '≤ 100.000đ', '★ 4.5+', 'Gần nhất', 'Giá thấp', 'Dành cho bạn'] :
    ['Open now','≤ 100,000đ','★ 4.5+','Nearest','Lowest price','For you'];
  const q = fold(searchQuery);
  const [now, setNow] = useState(() => new Date(Date.now() + 7 * 3600000));
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date(Date.now() + 7 * 3600000)), 60000);
    return () => clearInterval(timer);
  }, []);
  const liked = new Set(places.filter(p => isFavorite(p.id)).map(p => p.category));
  const distances = React.useMemo(() => {
    const result = new Map<string, number>();
    if (userCoords) {
      for (const place of places) {
        const km = roadDistance(userCoords, place);
        if (km != null) result.set(place.id,km);
      }
    }
    return result;
  }, [places,userCoords]);
  const distance = (p:Place) => distances.get(p.id) ?? Infinity;
  const score = (p: Place) => p.rating + Number(liked.has(p.category))*2 + Number(weatherCondition === 'rainy' && p.weather_suitability === 'indoor')*3;
  const matches = places.filter(p => p.is_active && fold([p.name,p.type,...p.tags].join(' ')).includes(q));
  const filteredPlaces = matches.filter(p => {
    if (selectedArea !== 'all' && p.area !== selectedArea || selectedCategory !== 'all' && p.category !== selectedCategory) return false;
    if (filters.includes(1) && p.avg_cost > 100000 || filters.includes(2) && p.rating < 4.5) return false;
    if (filters.includes(0)) return isOpenAt(p.open_hours, now);
    return true;
  });
  if (filters.includes(3) && isLiveGps) filteredPlaces.sort((a,b) => distance(a)-distance(b));
  if (filters.includes(4)) filteredPlaces.sort((a,b) => a.avg_cost-b.avg_cost);
  if (filters.includes(5)) filteredPlaces.sort((a,b) => score(b)-score(a));
  const choices = filteredPlaces.filter(p => !isFavorite(p.id));
  const choice = choices[skip % choices.length];
  const nearbyPlaces = !userCoords ? [] : places
    .filter(p => p.is_active && distances.has(p.id))
    .map(p => ({ ...p, distance: distance(p) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 5);

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={theme.primary}
            colors={[theme.primary]}
          />
        }
      >
        <View style={styles.quickActions}>
          <View style={{ flex: 1 }}><PlacesMap places={places} /></View>
          <TravelChat key={user?.id ?? 'guest'} onOpenPlace={onOpenPlace} onOpenItinerary={onOpenItinerary} />
        </View>
        {isLoading && (
          <Text style={{ color: theme.text, padding: 12 }}>
            {isVietnamese ? 'Đang tải địa điểm...' : 'Loading places...'}
          </Text>
        )}
        {error && (
          <TouchableOpacity onPress={handleRefresh}>
            <Text style={{ color: theme.text, padding: 12 }}>
              {error} {isVietnamese ? 'Nhấn để thử lại.' : 'Tap to retry.'}
            </Text>
          </TouchableOpacity>
        )}
        {!isLoading && !error && places.length === 0 && (
          <Text style={{ color: theme.text, padding: 12 }}>
            {isVietnamese ? 'Chưa có địa điểm đang hoạt động.' : 'No active places available.'}
          </Text>
        )}
        {/* HEADER */}
        <View style={[styles.header, { backgroundColor: theme.headerBg }]}>
          <View style={styles.headerTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.greetingText}>
                {user ? `${t('home_greeting_user')} ${user.name} 👋` : t('home_greeting_guest')}
              </Text>
              <Text style={styles.appNameText}>Vivu AI Travel Guide</Text>
            </View>
            {!user && (
              <TouchableOpacity style={styles.headerLoginBtn} onPress={() => openAuthModal('login')}>
                <Ionicons name="log-in-outline" size={14} color="#fff" />
                <Text style={styles.headerLoginText}>{t('home_login')}</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.areaSwitcher}>
            {([
              { k: 'danang', l: t('home_area_dn') },
              { k: 'hoian', l: t('home_area_ha') },
              { k: 'all', l: t('home_area_all') },
            ] as { k: Area | 'all'; l: string }[]).map((a) => (
              <TouchableOpacity
                key={a.k}
                style={[styles.areaButton, selectedArea === a.k && styles.areaButtonActive]}
                onPress={() => setSelectedArea(a.k)}
              >
                <Text style={[styles.areaText, selectedArea === a.k && styles.areaTextActive]}>{a.l}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.searchBar}>
            <Ionicons name="search" size={18} color="#64748B" style={{ marginRight: 8 }} />
            <TextInput
              style={styles.searchInput}
              placeholder={t('home_search_placeholder')}
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onFocus={() => { setFocused(true); setPanel(null); }}
              onSubmitEditing={() => remember(searchQuery)}
              maxLength={80}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color="#64748B" />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {focused && <View style={{ marginHorizontal: 16 }}>
          <Chips choices={q ? [...new Set(matches.slice(0,4).map(p => p.name))] : history.list}
            pick={value => { setSearchQuery(value); setSelectedArea('all'); setSelectedCategory('all'); setFilters([]); remember(value); }} />
          <TouchableOpacity onPress={() => { if (!q) history.save([]); setFocused(false); }}>
            <Text style={{ color: theme.textMuted, fontSize: 12, paddingVertical: 5 }}>{q || !history.list.length ? (isVietnamese ? 'Đóng' : 'Close') : isVietnamese ? 'Xóa lịch sử' : 'Clear history'}</Text>
          </TouchableOpacity>
        </View>}
        {!!unread && <TouchableOpacity style={{marginHorizontal:16,padding:12,borderRadius:14,backgroundColor:theme.blueLight}} onPress={() => {
          Alert.alert(isVietnamese?'Thông báo đóng góp':'Contributions',entries.slice(0,5).map(e=>e.name+' · '+(isVietnamese ? ({approved:'Đã duyệt',pending:'Chờ duyệt',rejected:'Từ chối',open:'Đang xử lý',dismissed:'Bác bỏ',closed_confirmed:'Đã xác nhận'} as Record<string,string>)[e.status] : e.status)+(e.reason?' — '+e.reason:'')).join('\n'));
          read();
        }}><Text style={{color:theme.primaryLight,fontWeight:'700'}}>{unread} {isVietnamese?'cập nhật đóng góp':'contribution updates'} · {entries[0]?.name} ›</Text></TouchableOpacity>}
        <TripCountdown open={onOpenItinerary} />
        <View style={styles.discoveryRow}>
          {shortcuts.map(({ key, icon, label, hint }) => {
            const expanded = panel === key;
            const color = expanded ? theme.primaryLight : theme.text;
            return (
              <TouchableOpacity
                key={key}
                accessibilityRole="button"
                accessibilityLabel={hint}
                accessibilityState={{ expanded }}
                onPress={() => setPanel(expanded ? null : key)}
                style={[styles.discoveryButton, {
                  backgroundColor: expanded ? theme.blueLight : theme.surface,
                  borderColor: expanded ? theme.primaryLight : theme.border,
                }]}
              >
                <Ionicons name={icon} size={17} color={theme.primaryLight} />
                <Text style={[styles.discoveryText, { color }]}>{label}</Text>
                <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={12} color={theme.textSub} />
              </TouchableOpacity>
            );
          })}
        </View>

        {panel === 'weather' && (
          <GlassWeatherCard
            weather={currentWeather}
            locationLabel={
              usingGpsWeather
                ? isVietnamese
                  ? '📍 Vị trí GPS của bạn'
                  : '📍 Your GPS Location'
                : activeWeatherArea === 'danang'
                ? isVietnamese
                  ? 'Đà Nẵng'
                  : 'Da Nang'
                : isVietnamese
                ? 'Hội An'
                : 'Hoi An'
            }
            isLive={usingGpsWeather || isLiveWeather}
            onRefresh={handleRefresh}
          />
        )}

        {panel === 'events' && (
          <View style={{ marginTop: 12 }}>
            <View style={[styles.sectionHeader, { marginTop: 4, marginBottom: 8 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="calendar-outline" size={15} color={theme.accent} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  {t('home_events_title')}
                </Text>
              </View>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
            >
              {MOCK_TRAVEL_EVENTS.map((ev, index) => {
                const palette = eventColors[index % eventColors.length];
                const ink = theme.isDark ? palette.nightInk : palette.ink;
                return (
                  <ScalePress
                    key={ev.id}
                    style={[styles.eventCard, {
                      backgroundColor: theme.isDark ? palette.dark : palette.light,
                      borderColor: ink + '33',
                    }]}
                    scaleTo={0.975}
                    onPress={onNavigateToPlanner}
                  >
                    <View style={styles.eventHeading}>
                      <Text style={styles.eventIcon}>{ev.icon}</Text>
                      <Text style={[styles.eventBadgeText, { color: ink }]}>
                        {isVietnamese ? ev.badge : ev.badgeEn || ev.badge}
                      </Text>
                      <Ionicons name="arrow-forward-circle" size={20} color={ink} />
                    </View>
                    <Text style={[styles.eventTitle, { color: theme.text }]} numberOfLines={2}>
                      {isVietnamese ? ev.title : ev.titleEn || ev.title}
                    </Text>
                    <Text style={[styles.eventDesc, { color: theme.textMuted }]} numberOfLines={2}>
                      {isVietnamese ? ev.description : ev.descriptionEn || ev.description}
                    </Text>
                    <View style={[styles.eventPeriod, { borderTopColor: ink + '33' }]}>
                      <Ionicons name="calendar-outline" size={13} color={ink} />
                      <Text style={[styles.eventDate, { color: ink }]}>
                        {isVietnamese ? ev.period : ev.periodEn || ev.period}
                      </Text>
                    </View>
                  </ScalePress>
                );
              })}
            </ScrollView>
          </View>
        )}

        {panel === 'food' && (
          <View style={{ marginTop: 14 }}>
            <View style={[styles.sectionHeader, { marginTop: 2, marginBottom: 8, flexWrap: 'wrap', gap: 6 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="restaurant-outline" size={15} color={theme.secondary} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  {t('home_food_title')}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => onNavigateToVision?.()}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
              >
                <Ionicons name="camera-outline" size={13} color={theme.primaryLight} />
                <Text style={{ fontSize: 11, fontWeight: '700', color: theme.primaryLight }}>
                  {t('home_food_scan')}
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
            >
              {MOCK_SPECIALTIES.filter(
                (d) => selectedArea === 'all' || d.area === selectedArea
              ).map((dish) => (
                <ScalePress
                  key={dish.id}
                  style={[
                    styles.foodTrailCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                  onPress={() => setSelectedDish(dish)}
                >
                  <View style={styles.foodTrailImgWrap}>
                    <Image source={{ uri: dish.image }} style={styles.foodTrailImg} />
                    <View
                      style={[
                        styles.areaTag,
                        dish.area === 'danang'
                          ? { backgroundColor: '#2563EB' }
                          : { backgroundColor: '#EA580C' },
                      ]}
                    >
                      <Text style={styles.areaTagText}>
                        {dish.area === 'danang'
                          ? isVietnamese ? 'Đà Nẵng' : 'Da Nang'
                          : isVietnamese ? 'Hội An' : 'Hoi An'}
                      </Text>
                    </View>
                    <View style={styles.foodVisionBadge}>
                      <Ionicons name="scan-outline" size={10} color="#38BDF8" />
                      <Text style={styles.foodVisionBadgeText}>Vision AI</Text>
                    </View>
                  </View>

                  <View style={{ padding: 10 }}>
                    <Text style={[styles.foodTrailName, { color: theme.text }]} numberOfLines={1}>
                      {dish.emoji} {isVietnamese ? dish.name : dish.nameEn}
                    </Text>
                    <Text
                      style={[styles.foodTrailTagline, { color: theme.textMuted }]}
                      numberOfLines={1}
                    >
                      {isVietnamese ? dish.tagline : dish.taglineEn}
                    </Text>
                    <View style={styles.foodTrailFooter}>
                      <Text style={{ fontSize: 10, fontWeight: '700', color: theme.emerald }}>
                        {dish.priceRange}
                      </Text>
                      <Text style={{ fontSize: 10, fontWeight: '700', color: theme.primaryLight }}>
                        {t('home_food_explore')}
                      </Text>
                    </View>
                  </View>
                </ScalePress>
              ))}
            </ScrollView>
          </View>
        )}

        {/* CATEGORY CHIPS */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryScroll}>
          {categories.map((cat) => {
            const active = selectedCategory === cat.key;
            return (
              <TouchableOpacity
                key={cat.key}
                style={[
                  styles.chip,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                  active && { backgroundColor: theme.blueLight, borderColor: theme.primaryLight },
                ]}
                onPress={() => setSelectedCategory(cat.key)}
              >
                <Text style={{ fontSize: 12 }}>{cat.icon}</Text>
                <Text style={[styles.chipText, { color: active ? theme.primaryLight : theme.textMuted }, active && { fontWeight: '700' }]}>
                  {cat.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* PLACES GRID */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            {selectedArea === 'all'
              ? t('home_places_all')
              : selectedArea === 'danang'
              ? t('home_places_dn')
              : t('home_places_ha')}
          </Text>
          <Text style={[styles.sectionCount, { color: theme.textMuted }]}>
            ({filteredPlaces.length} {t('home_places_count')})
          </Text>
        </View>

        <View style={{ marginHorizontal: 16, marginBottom: 10 }}>
          <Chips choices={labels} active={filters.map(i => labels[i])} pick={text => {
            const n = labels.indexOf(text);
            if (n === 3 && !isLiveGps && !filters.includes(3)) { void refreshLocation().then(point => { if (point) setFilters(old => [...old.filter(i => i < 3),3]); }); return; }
            setFilters(old => old.includes(n) ? old.filter(i => i !== n) : [...old.filter(i => n < 3 || i < 3), n]);
          }} />
          {filters.includes(5) && choice && <SwipeChoice place={choice} skip={() => setSkip(i => i+1)}
            like={() => handleHeart(choice.id)} open={() => onOpenPlace(choice)} />}
        </View>
        {places.length > 0 && (filteredPlaces.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Ionicons name="search-outline" size={36} color={theme.textSub} />
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {isVietnamese ? 'Không tìm thấy địa điểm' : 'No places found'}
            </Text>
            <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
              {isVietnamese
                ? 'Thử đổi từ khóa, bộ lọc danh mục hoặc khu vực khác nhé.'
                : 'Try another keyword, category filter, or area.'}
            </Text>
            <TouchableOpacity
              style={[styles.emptyBtn, { backgroundColor: theme.blueLight, borderColor: theme.primaryLight }]}
              onPress={() => {
                setSearchQuery('');
                setSelectedCategory('all');
                setFilters([]);
                setSelectedArea('all');
              }}
            >
              <Text style={[styles.emptyBtnText, { color: theme.primaryLight }]}>
                {isVietnamese ? 'Xóa bộ lọc' : 'Clear filters'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.placesGrid}>
            {filteredPlaces.map((place) => {
              const fav = isFavorite(place.id);
              return (
                <ScalePress
                  key={place.id}
                  style={[styles.placeCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
                  onPress={() => { remember(searchQuery); onOpenPlace(place); }}
                  scaleTo={0.97}
                >
                  <View style={styles.imageWrapper}>
                    <Image source={{ uri: place.image }} style={styles.placeImage} />
                    <View style={styles.ratingBadge}>
                      {place.review_count > 0 && <Ionicons name="star" size={10} color="#F59E0B" />}
                      <Text style={styles.ratingText}>{place.review_count > 0 ? place.rating : isVietnamese ? 'Mới' : 'New'}</Text>
                    </View>
                    <TouchableOpacity style={styles.heartBtn} onPress={e => { e.stopPropagation(); handleHeart(place.id); }} hitSlop={8}>
                      {fav ? <FadeInView duration={170} slideOffset={5}><Ionicons name="heart" size={16} color="#F43F5E" /></FadeInView>
                        : <Ionicons name="heart-outline" size={16} color="#fff" />}
                    </TouchableOpacity>
                    <View style={[styles.areaTag, place.area === 'danang' ? { backgroundColor: '#2563EB' } : { backgroundColor: '#EA580C' }]}>
                      <Text style={styles.areaTagText}>
                        {place.area === 'danang'
                          ? isVietnamese ? 'Đà Nẵng' : 'Da Nang'
                          : isVietnamese ? 'Hội An' : 'Hoi An'}
                      </Text>
                    </View>
                  </View>
                  <View style={{ padding: 10 }}>
                    <Text style={[styles.placeName, { color: theme.text }]} numberOfLines={1}>{place.name}</Text>
                    <Text style={[styles.placeType, { color: theme.textMuted }]} numberOfLines={1}>{place.type}</Text>
                    
                    {place.best_time && (
                      <View style={[styles.bestTimeBadge, { backgroundColor: theme.bg, borderColor: theme.border }]}>
                        <Text style={[styles.bestTimeText, { color: theme.secondary }]} numberOfLines={1}>
                          ⏰ {place.best_time.split('(')[0].trim()}
                        </Text>
                      </View>
                    )}

                    {weatherCondition === 'rainy' && place.weather_suitability === 'indoor' && (
                      <View style={[styles.bestTimeBadge, { backgroundColor: theme.blueLight, borderColor: theme.primaryLight, marginTop: 3 }]}>
                        <Text style={[styles.bestTimeText, { color: theme.primaryLight }]} numberOfLines={1}>
                          {isVietnamese ? '☔ Thích hợp trú mưa' : '☔ Great for rainy days'}
                        </Text>
                      </View>
                    )}

                    <View style={[styles.placeFooter, { borderTopColor: theme.border }]}>
                      <Text style={[styles.placeCost, { color: theme.emerald }]}>{formatCurrency(place.avg_cost)}</Text>
                      <Text style={[styles.placeHours, { color: theme.textSub }]}>{place.open_hours.startsWith('Cả ngày') ? (isVietnamese ? 'Cả ngày' : 'All day') : place.open_hours.split(' ')[0]}</Text>
                    </View>
                  </View>
                </ScalePress>
              );
            })}
          </View>
        ))}

        {/* AI BANNER */}
        <View style={[styles.aiBanner, { backgroundColor: theme.amberLight, borderColor: 'rgba(245,158,11,0.35)' }]}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <View style={styles.aiBadge}>
              <Ionicons name="sparkles" size={12} color={theme.secondary} />
              <Text style={[styles.aiBadgeText, { color: theme.secondary }]}>{t('home_ai_badge')}</Text>
            </View>
            <Text style={[styles.aiBannerTitle, { color: theme.text }]}>{t('home_ai_title')}</Text>
            <Text style={[styles.aiBannerSub, { color: theme.textMuted }]}>
              {t('home_ai_sub')}
            </Text>
          </View>
          <ScalePress
            style={[styles.aiBannerButton, { backgroundColor: theme.isDark ? '#B45309' : '#B54708' }]}
            onPress={onNavigateToPlanner}
          >
            <Text style={styles.aiBannerButtonText}>{t('home_ai_cta')}</Text>
            <Ionicons name="arrow-forward" size={14} color="#fff" />
          </ScalePress>
        </View>

        {/* GPS NEARBY */}
        <View style={styles.sectionHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="location" size={16} color={theme.emerald} />
            <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('home_nearby_title')}</Text>
          </View>
          <TouchableOpacity onPress={refreshLocation}>
            <Text style={[styles.sectionCount, { color: isLiveGps ? theme.emerald : theme.textMuted, fontWeight: '700' }]}>
              {isLiveGps
                ? '• GPS'
                : isVietnamese
                ? 'Bật định vị'
                : 'Enable location'}
            </Text>
          </TouchableOpacity>
        </View>

        {sim.gpsDenied || !userCoords ? (
          <View style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border, marginHorizontal: 16 }]}>
            <Ionicons name="location-outline" size={36} color={theme.rose} />
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {gpsState === 'disabled' ? (isVietnamese ? 'Định vị đang tắt' : 'Location is off')
                : gpsState === 'inaccurate' ? (isVietnamese ? 'Tín hiệu vị trí chưa chính xác' : 'Location too imprecise')
                : gpsState === 'loading' ? (isVietnamese ? 'Đang lấy vị trí…' : 'Locating…') : (isVietnamese ? 'Chưa có vị trí chính xác' : 'Precise location unavailable')}
            </Text>
            <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
              {isVietnamese
                ? 'Bật Vị trí và cho phép Vivu AI dùng vị trí chính xác khi mở ứng dụng. Nếu đã từ chối, hãy kiểm tra quyền trong Cài đặt.'
                : 'Vivu AI needs GPS access to display places near you. You can still browse all places above.'}
            </Text>
            <TouchableOpacity
              style={[styles.emptyBtn, { backgroundColor: theme.primary, borderColor: theme.primary }]}
              onPress={() => {
                setSim({ gpsDenied: false });
                refreshLocation();
              }}
            >
              <Text style={[styles.emptyBtnText, { color: '#fff' }]}>
                {isVietnamese ? 'Lấy vị trí của tôi' : 'Grant location access'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ paddingHorizontal: 16, gap: 10 }}>
            <Text style={{ color:theme.textMuted, fontSize:12 }}>
              {nearbyPlaces.length
                ? (isVietnamese ? 'Quãng đường ước tính theo đường bộ' : 'Estimated road distance')
                : (isVietnamese ? 'Chưa tìm thấy đường trong vùng Đà Nẵng – Hội An.' : 'No route in the Da Nang – Hoi An area.')}
            </Text>
            <Text style={{color:theme.textMuted,fontSize:11}} onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}>© OpenStreetMap contributors · ODbL</Text>
            {nearbyPlaces.map((item) => (
              <TouchableOpacity
                key={'nearby-' + item.id}
                style={[styles.nearbyItem, { backgroundColor: theme.surface, borderColor: theme.border }]}
                activeOpacity={0.8}
                onPress={() => onOpenPlace(item)}
              >
                <Image source={{ uri: item.image }} style={styles.nearbyImage} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={styles.nearbyHeaderRow}>
                    <Text style={[styles.nearbyName, { color: theme.text }]} numberOfLines={1}>{item.name}</Text>
                    <View style={[styles.distanceBadge, { backgroundColor: theme.emeraldLight }]}>
                      <Text style={[styles.distanceText, { color: theme.emerald }]}>≈ {formatDistance(item.distance)}</Text>
                    </View>
                  </View>
                  <Text style={[styles.nearbyDesc, { color: theme.textMuted }]} numberOfLines={1}>{item.description}</Text>
                  <View style={styles.nearbyFooter}>
                    <Text style={[styles.nearbyCost, { color: theme.emerald }]}>{formatCurrency(item.avg_cost)}</Text>
                    <Text style={{ fontSize: 10, color: theme.amber }}>{item.review_count > 0 ? `★ ${item.rating} (${item.review_count})` : isVietnamese ? 'Mới' : 'New'}</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* ĐỀ XUẤT ĐỊA ĐIỂM */}
        <View style={[styles.suggestCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="add-circle" size={30} color={theme.primaryLight} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: theme.text }}>{t('home_suggest_title')}</Text>
            <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 2 }}>{t('home_suggest_sub')}</Text>
          </View>
          <TouchableOpacity
            style={[styles.suggestBtn, { backgroundColor: theme.primary }]}
            onPress={handleSuggest}
          >
            <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{t('home_suggest_btn')}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {suggestOpen && <SuggestPlaceModal visible onClose={() => setSuggestOpen(false)} />}

      {/* MODAL CHI TIẾT MÓN ĐẶC SẢN (BẢN ĐỒ ẨM THỰC XỨ QUẢNG) */}
      <Modal
        visible={!!selectedDish}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedDish(null)}
      >
        <View style={styles.dishModalOverlay}>
          {selectedDish && (
            <View style={[styles.dishModalSheet, { backgroundColor: theme.surface }]}>
              <View style={styles.dishHeroWrap}>
                <Image source={{ uri: selectedDish.image }} style={styles.dishHeroImg} />
                <TouchableOpacity
                  style={styles.dishCloseBtn}
                  onPress={() => setSelectedDish(null)}
                >
                  <Ionicons name="close" size={20} color="#fff" />
                </TouchableOpacity>
                <View style={styles.dishHeroBadgeRow}>
                  <View
                    style={[
                      styles.dishAreaPill,
                      {
                        backgroundColor:
                          selectedDish.area === 'danang' ? '#2563EB' : '#EA580C',
                      },
                    ]}
                  >
                    <Text style={{ color: '#fff', fontSize: 10, fontWeight: '800' }}>
                      {isVietnamese
                        ? `Đặc sản ${selectedDish.area === 'danang' ? 'Đà Nẵng' : 'Hội An'}`
                        : `${selectedDish.area === 'danang' ? 'Da Nang' : 'Hoi An'} Specialty`}
                    </Text>
                  </View>
                  <View style={styles.dishPricePill}>
                    <Text style={{ color: '#10B981', fontSize: 10, fontWeight: '800' }}>
                      {selectedDish.priceRange}
                    </Text>
                  </View>
                </View>
              </View>

              <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
                <View>
                  <Text style={{ fontSize: 18, fontWeight: '800', color: theme.text }}>
                    {selectedDish.emoji} {isVietnamese ? selectedDish.name : selectedDish.nameEn}
                  </Text>
                  <Text style={{ fontSize: 12, color: theme.secondary, fontWeight: '600', marginTop: 2 }}>
                    {isVietnamese ? selectedDish.tagline : selectedDish.taglineEn}
                  </Text>
                </View>

                <View
                  style={[
                    styles.dishStoryBox,
                    { backgroundColor: theme.bg, borderColor: theme.border },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: '800', color: theme.text, marginBottom: 4 }}>
                    {isVietnamese ? '📖 Câu chuyện văn hóa ẩm thực' : '📖 Culinary Heritage Story'}
                  </Text>
                  <Text style={{ fontSize: 12, color: theme.textMuted, lineHeight: 18 }}>
                    {isVietnamese ? selectedDish.story : selectedDish.storyEn}
                  </Text>
                </View>

                <View
                  style={[
                    styles.dishStoryBox,
                    { backgroundColor: theme.amberLight, borderColor: theme.amber },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: '800', color: theme.secondary, marginBottom: 4 }}>
                    {isVietnamese
                      ? '🍴 Bí quyết ăn đúng điệu người bản xứ'
                      : '🍴 How Locals Enjoy This Dish'}
                  </Text>
                  <Text style={{ fontSize: 12, color: theme.text, lineHeight: 18 }}>
                    {isVietnamese ? selectedDish.howToEat : selectedDish.howToEatEn}
                  </Text>
                </View>

                {/* Danh sách quán chuẩn vị trong hệ thống */}
                <View>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: theme.text, marginBottom: 8 }}>
                    {isVietnamese
                      ? '📍 Quán chuẩn vị trong hệ thống Vivu AI'
                      : '📍 Authentic Spots in Vivu AI'}
                  </Text>
                  {places
                    .filter(
                      (p) =>
                        selectedDish.recommendedPlaceIds.includes(p.id) && p.is_active
                    )
                    .map((p) => (
                      <View
                        key={p.id}
                        style={[
                          styles.dishPlaceRow,
                          { backgroundColor: theme.bg, borderColor: theme.border },
                        ]}
                      >
                        <Image source={{ uri: p.image }} style={styles.dishPlaceThumb} />
                        <View style={{ flex: 1 }}>
                          <Text
                            style={{ fontSize: 12, fontWeight: '800', color: theme.text }}
                            numberOfLines={1}
                          >
                            {p.name}
                          </Text>
                          <Text style={{ fontSize: 10, color: theme.textSub, marginTop: 2 }}>
                            {p.review_count > 0 ? `★ ${p.rating} (${p.review_count})` : isVietnamese ? 'Mới' : 'New'} • {formatCurrency(p.avg_cost)} •{' '}
                            {isVietnamese ? 'Mở:' : 'Open:'} {p.open_hours}
                          </Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          <TouchableOpacity
                            style={[
                              styles.dishPlaceBtn,
                              { backgroundColor: theme.blueLight, borderColor: theme.primaryLight },
                            ]}
                            onPress={() => {
                              const target = p;
                              setSelectedDish(null);
                              onOpenPlace(target);
                            }}
                          >
                            <Text style={{ fontSize: 10, fontWeight: '700', color: theme.primaryLight }}>
                              {isVietnamese ? 'Chi tiết' : 'Details'}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[
                              styles.dishPlaceBtn,
                              { backgroundColor: theme.primary, borderColor: theme.primary },
                            ]}
                            onPress={() => {
                              if (!plan) {
                                setSelectedDish(null);
                                Alert.alert(
                                  isVietnamese ? 'Chưa có lịch trình' : 'No itinerary yet',
                                  isVietnamese
                                    ? 'Hãy tạo lịch trình bằng AI trước rồi thêm quán này vào.'
                                    : 'Generate an AI itinerary first before adding this spot.',
                                  [
                                    { text: isVietnamese ? 'Để sau' : 'Later', style: 'cancel' },
                                    { text: isVietnamese ? 'Tạo lịch' : 'Plan Now', onPress: onNavigateToPlanner },
                                  ]
                                );
                                return;
                              }
                              if (plan.days[0].items.some((it) => it.place_id === p.id)) {
                                Alert.alert(
                                  isVietnamese ? 'Đã có trong lịch' : 'Already added',
                                  isVietnamese
                                    ? `${p.name} đã có trong Ngày 1.`
                                    : `${p.name} is already in Day 1.`
                                );
                                return;
                              }
                              addPlaceToDay(0, p);
                              Alert.alert(
                                isVietnamese ? 'Đã thêm!' : 'Added!',
                                isVietnamese
                                  ? `Đã thêm "${p.name}" vào Ngày 1 của lịch trình.`
                                  : `Added "${p.name}" to Day 1 of your itinerary.`
                              );
                            }}
                          >
                            <Text style={{ fontSize: 10, fontWeight: '700', color: '#fff' }}>
                              {isVietnamese ? '+ Lịch' : '+ Trip'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}
                </View>

                {/* Nút kết nối thẳng sang Gemini Vision AI */}
                <TouchableOpacity
                  style={[styles.dishVisionBtn, { backgroundColor: theme.primary }]}
                  onPress={() => {
                    const key = selectedDish.id;
                    setSelectedDish(null);
                    setActiveVisionSample(key);
                    onNavigateToVision?.();
                  }}
                >
                  <Ionicons name="scan-circle-outline" size={20} color="#fff" />
                  <Text style={styles.dishVisionBtnText}>
                    {isVietnamese
                      ? 'Mở Camera Gemini Vision AI quét thử món này'
                      : 'Open Gemini Vision AI Camera to Scan Dish'}
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  quickActions: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  scrollContent: { paddingBottom: 24 },
  header: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  greetingText: { fontSize: 11, color: '#DBEAFE', fontWeight: '600' },
  appNameText: { fontSize: 18, fontWeight: '800', color: '#fff', marginTop: 2 },
  headerLoginBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, gap: 4 },
  headerLoginText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  areaSwitcher: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 18, padding: 3, alignSelf: 'flex-start', marginBottom: 12 },
  areaButton: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14 },
  areaButtonActive: { backgroundColor: '#fff' },
  areaText: { fontSize: 11, color: '#fff', fontWeight: '600' },
  areaTextActive: { color: '#1D4ED8', fontWeight: '700' },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 12, height: 40 },
  searchInput: { flex: 1, fontSize: 12, color: '#0F172A' },
  aiBanner: { marginHorizontal: 16, marginTop: 14, padding: 14, borderRadius: 18, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  aiBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  aiBadgeText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  aiBannerTitle: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  aiBannerSub: { fontSize: 10, marginTop: 1 },
  aiBannerButton: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 4 },
  aiBannerButtonText: { fontSize: 11, fontWeight: '700', color: '#fff' },
  discoveryRow: { flexDirection: 'row', gap: 6, marginHorizontal: 14, marginTop: 12 },
  discoveryButton: { flex: 1, minHeight: 44, paddingVertical: 6, borderRadius: 14, borderWidth: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 },
  discoveryText: { fontSize: 12, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  categoryScroll: { paddingHorizontal: 16, gap: 8, marginTop: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, borderWidth: 1, gap: 6 },
  chipText: { fontSize: 11, fontWeight: '500' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginTop: 20, marginBottom: 10 },
  sectionTitle: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  sectionCount: { fontSize: 11 },
  placesGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, justifyContent: 'space-between' },
  placeCard: { width: '48%', borderRadius: 16, overflow: 'hidden', marginBottom: 12, borderWidth: 1 },
  imageWrapper: { height: 105, position: 'relative' },
  placeImage: { width: '100%', height: '100%' },
  ratingBadge: { position: 'absolute', top: 6, left: 6, backgroundColor: 'rgba(15,23,42,0.85)', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 6, gap: 3 },
  ratingText: { fontSize: 9, color: '#F59E0B', fontWeight: '700' },
  heartBtn: { position: 'absolute', top: 5, right: 5, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  areaTag: { position: 'absolute', bottom: 6, right: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 10 },
  areaTagText: { fontSize: 8, color: '#fff', fontWeight: '700' },
  placeName: { fontSize: 12, fontWeight: '700' },
  placeType: { fontSize: 10, marginTop: 2 },
  placeFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingTop: 6, borderTopWidth: 1 },
  placeCost: { fontSize: 10, fontWeight: '700' },
  placeHours: { fontSize: 9 },
  emptyCard: { marginHorizontal: 16, padding: 24, borderRadius: 18, borderWidth: 1, alignItems: 'center', gap: 6 },
  emptyTitle: { fontSize: 14, fontWeight: '800', marginTop: 4 },
  emptyDesc: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  emptyBtn: { marginTop: 10, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 12, borderWidth: 1 },
  emptyBtnText: { fontSize: 12, fontWeight: '700' },
  nearbyItem: { flexDirection: 'row', borderRadius: 16, padding: 10, borderWidth: 1, alignItems: 'center' },
  nearbyImage: { width: 60, height: 60, borderRadius: 12 },
  nearbyHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  nearbyName: { fontSize: 12, fontWeight: '700', flex: 1 },
  distanceBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, marginLeft: 6 },
  distanceText: { fontSize: 9, fontWeight: '700' },
  nearbyDesc: { fontSize: 10, marginTop: 2 },
  nearbyFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  nearbyCost: { fontSize: 10, fontWeight: '600' },
  suggestCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 20, padding: 14, borderRadius: 16, borderWidth: 1 },
  suggestBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12 },
  weatherCard: { marginHorizontal: 16, marginTop: 12, padding: 12, borderRadius: 16, borderWidth: 1 },
  weatherHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  weatherTempText: { fontSize: 16, fontWeight: '800' },
  weatherLabelText: { fontSize: 11, fontWeight: '700' },
  weatherLiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  weatherTipBox: { flexDirection: 'row', alignItems: 'flex-start', padding: 8, borderRadius: 10, marginTop: 8, gap: 6 },
  weatherTipText: { fontSize: 11, lineHeight: 16, flex: 1 },
  eventCard: { width: 244, padding: 13, borderRadius: 18, borderWidth: 1 },
  eventHeading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eventIcon: { fontSize: 17 },
  eventBadgeText: { flex: 1, fontSize: 11, fontWeight: '700' },
  eventTitle: { fontSize: 14, lineHeight: 18, fontWeight: '800', marginTop: 6 },
  eventDesc: { fontSize: 11, lineHeight: 15, marginTop: 4, marginBottom: 10 },
  eventPeriod: { marginTop: 'auto', paddingTop: 8, borderTopWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  eventDate: { flex: 1, fontSize: 11, fontWeight: '700' },
  bestTimeBadge: { paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6, borderWidth: 1, marginTop: 4 },
  bestTimeText: { fontSize: 9, fontWeight: '600' },
  foodTrailCard: {
    width: 215,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  foodTrailImgWrap: {
    height: 100,
    position: 'relative',
  },
  foodTrailImg: {
    width: '100%',
    height: '100%',
  },
  foodVisionBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    gap: 3,
  },
  foodVisionBadgeText: {
    fontSize: 8,
    fontWeight: '800',
    color: '#38BDF8',
  },
  foodTrailName: {
    fontSize: 12,
    fontWeight: '800',
  },
  foodTrailTagline: {
    fontSize: 10,
    marginTop: 2,
  },
  foodTrailFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  dishModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  dishModalSheet: {
    width: '100%',
    maxWidth: 520,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    overflow: 'hidden',
  },
  dishHeroWrap: {
    height: 185,
    position: 'relative',
  },
  dishHeroImg: {
    width: '100%',
    height: '100%',
  },
  dishCloseBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dishHeroBadgeRow: {
    position: 'absolute',
    bottom: 10,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dishAreaPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  dishPricePill: {
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  dishStoryBox: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  dishPlaceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
  },
  dishPlaceThumb: {
    width: 48,
    height: 48,
    borderRadius: 10,
  },
  dishPlaceBtn: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  dishVisionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 2,
  },
  dishVisionBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
});
