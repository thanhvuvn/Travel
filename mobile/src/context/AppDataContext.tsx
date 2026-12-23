import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from '../utils/dialog';
import { useTripLibrary } from '../services/tripLibrary';
import React, { createContext, useCallback, useContext, useEffect, useState, useRef } from 'react';
import { VisionSampleKey } from '../data/mockSpecialties';
import { fetchLiveWeather } from '../services/weatherService';
import { ItineraryDay, ItineraryItem, Place, Area, WeatherCondition, WeatherInfo } from '../types';
import { calculateHaversineDistance } from '../utils/distance';
import { parseTimeRange } from '../utils/scheduleValidator';
import { useAuth } from './AuthContext';
import { usePlaces } from './PlacesContext';
import {
  addFavorite,
  deleteItinerary,
  fetchFavorites,
  generateAiPlan,
  removeFavorite,
  SavedItinerary,
  saveItinerary,
} from '../services/aiApi';

export const TIME_SLOTS = [
  '07:30 - 08:30',
  '09:00 - 11:00',
  '12:00 - 13:30',
  '15:00 - 17:00',
  '19:00 - 20:30',
];

export const GUEST_AI_LIMIT = 2;

export interface PlanParams {
  startDate?: string;
  area: Area | 'both';
  days: number;
  people: number;
  interests: string[];
  budget: number;
  event?: string;
  weatherPreference?: WeatherCondition;
}

export interface PlanState {
  extraCost?: number;
  fallback?: boolean;
  params: PlanParams;
  days: ItineraryDay[];
}

export interface SimState {
  aiError: boolean;
  gpsDenied: boolean;
  cameraDenied: boolean;
}

export type CreatePlanResult = 'ok' | 'limit' | 'error' | 'empty';

interface AppDataValue {
  syncState: string;
  retrySync: () => Promise<boolean>;
  shareTrip: (id: string, enabled: boolean) => Promise<void>;
  setExtraCost: (value: number) => void;
  editDays: (days: ItineraryDay[]) => void;
  // Yêu thích
  favorites: string[];
  isFavorite: (placeId: string) => boolean;
  toggleFavorite: (placeId: string) => void;

  // Thời tiết hiện tại (động)
  weatherCondition: WeatherCondition;
  setWeatherCondition: (c: WeatherCondition) => void;
  liveWeather: Record<Area, WeatherInfo> | null;
  isLiveWeather: boolean;
  refreshWeather: () => Promise<void>;

  // Mẫu quét ảnh Vision AI đang chọn (kết nối Food Trail <-> Vision)
  activeVisionSample: VisionSampleKey;
  setActiveVisionSample: (k: VisionSampleKey) => void;

  // Lịch trình
  plan: PlanState | null;
  savedItineraryId: string | null;
  savedItineraries: SavedItinerary[];
  guestUsed: number;
  createPlan: (params: PlanParams) => Promise<CreatePlanResult>;
  saveCurrentPlan: () => Promise<boolean>;
  deleteSavedItinerary: (id: string) => Promise<void>;
  openSavedItinerary: (id: string) => void;
  clearPlan: () => void;
  moveItem: (dayIndex: number, index: number, dir: 'up' | 'down') => void;
  removeItem: (dayIndex: number, index: number) => void;
  addPlaceToDay: (dayIndex: number, place: Place) => void;
  regenerateDay: (dayIndex: number) => void;
  optimizeDay: (dayIndex: number) => void;

  // Mô phỏng trạng thái lỗi (phục vụ demo)
  sim: SimState;
  setSim: (patch: Partial<SimState>) => void;
}

const noop = () => {};

const AppDataContext = createContext<AppDataValue>({
  syncState: 'ok', retrySync: async () => false, shareTrip: async () => {}, editDays: noop, setExtraCost: noop,
  favorites: [],
  isFavorite: () => false,
  toggleFavorite: noop,
  weatherCondition: 'sunny',
  setWeatherCondition: noop,
  liveWeather: null,
  isLiveWeather: false,
  refreshWeather: async () => {},
  activeVisionSample: 'miquang',
  setActiveVisionSample: noop,
  plan: null,
  savedItineraryId: null,
  savedItineraries: [],
  guestUsed: 0,
  createPlan: async () => 'error',
  saveCurrentPlan: async () => false,
  deleteSavedItinerary: async () => {},
  openSavedItinerary: noop,
  clearPlan: noop,
  moveItem: noop,
  removeItem: noop,
  addPlaceToDay: noop,
  regenerateDay: noop,
  optimizeDay: noop,
  sim: { aiError: false, gpsDenied: false, cameraDenied: false },
  setSim: noop,
});

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Sắp xếp theo "điểm gần nhau" (nearest neighbor), bắt đầu bằng quán ăn nếu có */
function orderByProximity(list: Place[]): Place[] {
  if (list.length <= 2) return list;
  const remaining = [...list];
  const startIdx = Math.max(
    0,
    remaining.findIndex((p) => p.category === 'food')
  );
  const result: Place[] = [remaining.splice(startIdx, 1)[0]];
  while (remaining.length) {
    const last = result[result.length - 1];
    let best = 0;
    let bestDist = Infinity;
    remaining.forEach((p, i) => {
      const d = calculateHaversineDistance(last.lat, last.lng, p.lat, p.lng);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    result.push(remaining.splice(best, 1)[0]);
  }
  return result;
}

function buildDay(
  dayNumber: number,
  dayArea: Area,
  pool: Place[],
  params: PlanParams,
  exclude: Set<string>
): ItineraryDay {
  const count = Math.min(params.days <= 2 ? 5 : 4, pool.length);
  let candidates = pool.filter((p) => !exclude.has(p.id));
  if (candidates.length < count) {
    candidates = [...candidates, ...pool.filter((p) => exclude.has(p.id))];
  }

  const scored = shuffle(candidates)
    .map((p) => {
      let score = 0;
      if (params.interests.includes(p.category)) score += 2;
      // Ưu tiên theo sự kiện đặc biệt
      if (params.event && params.event !== 'none' && p.events?.includes(params.event)) {
        score += 5;
      }
      // Ưu tiên theo thời tiết
      if (params.weatherPreference === 'rainy') {
        if (p.weather_suitability === 'indoor') score += 3;
        if (p.category === 'beach') score -= 3;
      } else if (params.weatherPreference === 'sunny') {
        if (p.weather_suitability === 'sunny' || p.category === 'beach') score += 2;
      }
      return { p, s: score };
    })
    .sort((a, b) => b.s - a.s)
    .slice(0, count)
    .map((x) => x.p);

  const items: ItineraryItem[] = orderByProximity(scored).map((p, i) => {
    let noteText = p.description;
    if (p.best_time) {
      noteText = `⏰ Giờ vàng: ${p.best_time}. ${p.description}`;
    }
    return {
      id: `${p.id}-${Date.now()}-${Math.floor(Math.random() * 1e4)}`,
      place_id: p.id,
      place: p,
      time: TIME_SLOTS[i] ?? '21:00 - 22:00',
      note: noteText,
      est_cost: p.avg_cost * params.people,
    };
  });

  return { day: dayNumber, area: items[0]?.place?.area ?? dayArea, items };
}

function poolFor(params: PlanParams, dayIndex: number, places: Place[]): { area: Area; pool: Place[] } {
  const active = places.filter((p) => p.is_active);
  if (params.area === 'both') {
    if (params.days === 1) return { area: 'danang', pool: active };
    const area: Area = dayIndex % 2 === 0 ? 'danang' : 'hoian';
    return { area, pool: active.filter((p) => p.area === area) };
  }
  return { area: params.area, pool: active.filter((p) => p.area === params.area) };
}

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { places } = usePlaces();
  const { role, user, offlineOwner, reconnect, isLoading: authLoading } = useAuth();
  const userId = user?.id;

  const [favorites, setFavorites] = useState<string[]>([]);
  const [weatherCondition, setWeatherConditionState] = useState<WeatherCondition>('sunny');
  const [liveWeather, setLiveWeather] = useState<Record<Area, WeatherInfo> | null>(null);
  const [isLiveWeather, setIsLiveWeather] = useState(false);

  const refreshWeather = useCallback(async () => {
    const data = await fetchLiveWeather();
    if (data) {
      setLiveWeather(data);
      setWeatherConditionState(data.danang.condition);
      setIsLiveWeather(true);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(refreshWeather, 0);
    return () => clearTimeout(timer);
  }, [refreshWeather]);

  const setWeatherCondition = (c: WeatherCondition) => {
    setWeatherConditionState(c);
    setIsLiveWeather(false);
  };
  const [activeVisionSample, setActiveVisionSample] = useState<VisionSampleKey>('miquang');
  const [plan, setPlan] = useState<PlanState | null>(null);
  const [savedItineraryId, setSavedItineraryId] = useState<string | null>(null);
  const owner = role === 'admin' ? undefined : userId ?? offlineOwner;
  const { savedItineraries, saveRows: setSavedItineraries, share: shareTrip, sync: syncPending, syncState } = useTripLibrary(owner, !!userId);
  const retrySync = async () => {
    if (offlineOwner) { await reconnect(); return false; }
    return syncPending();
  };
  const priorOwner = useRef(owner);
  const saving = useRef(false);
  const activePlan = useRef<PlanState | null>(null);
  useEffect(() => { activePlan.current = plan; }, [plan]);
  const draftKey = owner ? 'vivu.draft.' + owner : '';
  const [draftReady, setDraftReady] = useState('');
  useEffect(() => {
    if (!draftKey || authLoading) return;
    let active = true;
    AsyncStorage.getItem(draftKey).then(raw => {
      if (!active || !raw) return;
      const draft = JSON.parse(raw) as PlanState;
      if (draft?.params && draft.days?.length) setPlan(prev => prev ?? draft);
    }).catch(() => {}).finally(() => { if (active) setDraftReady(draftKey); });
    return () => { active = false; };
  }, [draftKey, authLoading]);
  useEffect(() => {
    if (!draftKey || draftReady !== draftKey || authLoading) return;
    const operation = plan && !savedItineraryId ? AsyncStorage.setItem(draftKey, JSON.stringify(plan)) : AsyncStorage.removeItem(draftKey);
    void operation.catch(() => { Alert.alert('Vivu AI', 'Không thể lưu bản nháp trên thiết bị.'); });
  }, [plan, savedItineraryId, draftKey, draftReady, authLoading]);
  const [guestUsed, setGuestUsed] = useState(0);
  const guestLock = useRef(false);
  useEffect(() => {
    const refresh = async () => {
      const raw = await AsyncStorage.getItem('vivu.guest.plans');
      const usage = raw && JSON.parse(raw);
      setGuestUsed(usage?.until > Date.now() ? usage.count : 0);
    };
    void refresh().catch(()=>{});
    const timer = setInterval(() => void refresh().catch(()=>{}), 60000);
    return () => clearInterval(timer);
  }, []);
  const [sim, setSimState] = useState<SimState>({
    aiError: false,
    gpsDenied: false,
    cameraDenied: false,
  });

  useEffect(() => {
    let active = true;
    const reset = !!priorOwner.current && priorOwner.current !== owner;
    priorOwner.current = owner;
    queueMicrotask(() => {
      if (!active) return;
      setFavorites([]);
      if (reset) { setDraftReady(''); setPlan(null); setSavedItineraryId(null); }
    });
    if (userId && owner) fetchFavorites().then(list => {
      if (active) setFavorites(list.map(f => f.place_id));
    }).catch(() => {});
    return () => { active = false; };
  }, [userId, owner]);

  const setSim = (patch: Partial<SimState>) => setSimState((prev) => ({ ...prev, ...patch }));

  const isFavorite = (id: string) => favorites.includes(id);
  const toggleFavorite = (id: string) => {
    const currentlyFav = favorites.includes(id);
    setFavorites((prev) => (currentlyFav ? prev.filter((x) => x !== id) : [...prev, id]));
    if (!user) return;
    const req = currentlyFav ? removeFavorite(id) : addFavorite(id);
    req.catch(() => {
      setFavorites((prev) => (currentlyFav ? [...prev, id] : prev.filter((x) => x !== id)));
    });
  };

  const serializeItems = (days: ItineraryDay[]) =>
    days.flatMap((d) =>
      d.items.map((it, idx) => ({
        day_number: d.day,
        area: it.place?.area ?? d.area,
        order_index: idx,
        time: it.time,
        place_id: it.place_id,
        note: it.note,
        est_cost: it.est_cost,
      }))
    );

  const createPlan = async (params: PlanParams): Promise<CreatePlanResult> => {
    if (sim.aiError || guestLock.current) return 'error';
    guestLock.current = true;
    try {
      const usage = role === 'guest' ? JSON.parse(await AsyncStorage.getItem('vivu.guest.plans') || 'null') : null;
      const used = usage?.until > Date.now() ? usage.count : 0;
      if (role === 'guest' && used >= GUEST_AI_LIMIT) return 'limit';
      const result = await generateAiPlan(params);
      if (!result.days?.length) return 'empty';
      if (role === 'guest') {
        await AsyncStorage.setItem('vivu.guest.plans', JSON.stringify({count:used+1,until:used ? usage.until : Date.now()+86400000}));
        setGuestUsed(used + 1);
      }
      setSavedItineraryId(null);
      setPlan({ params, days: result.days, fallback: result.source === 'fallback' });
      return 'ok';
    } catch { return 'error'; }
    finally { guestLock.current = false; }
  };

  const saveCurrentPlan = async (snapshot?: PlanState): Promise<boolean> => {
    const current = snapshot ?? plan;
    if (!current || !user) return false;
    const items = serializeItems(current.days);
    const totalCost = items.reduce((sum, it) => sum + it.est_cost, 0);
    const areaLabel = current.params.area === 'danang' ? 'Đà Nẵng' : current.params.area === 'hoian' ? 'Hội An' : 'Đà Nẵng - Hội An';
    const title = `Hành Trình ${areaLabel} (${current.params.days} Ngày)`;
    if (savedItineraryId) {
      if (!await retrySync()) throw new Error('Chưa đồng bộ xong. Kiểm tra kết nối và thử lại.');
      return true;
    }
    if (saving.current) return false;
    saving.current = true;
    try {
      const created = await saveItinerary({
        extra_cost: current.extraCost ?? 0,
        start_date: current.params.startDate,
        interests: current.params.interests,
        title,
        area: current.params.area,
        days: current.params.days,
        people: current.params.people,
        budget: current.params.budget,
        total_cost: totalCost,
        event: current.params.event,
        weather: current.params.weatherPreference,
        items,
      });
      if (priorOwner.current !== user.id) return false;
      const latest = activePlan.current;
      const stillOpen = latest?.params === current.params;
      if (stillOpen) setSavedItineraryId(created.id);
      const revised = stillOpen && latest !== current ? { ...pendingTrip(created, latest.days), extra_cost: latest.extraCost ?? 0 } : created;
      setSavedItineraries((prev) => [revised, ...prev.filter(t => t.id !== created.id)]);
      return true;
    } finally { saving.current = false; }
  };

  const deleteSavedItinerary = async (id: string) => {
    await deleteItinerary(id);
    setSavedItineraries((prev) => prev.filter((it) => it.id !== id));
    if (savedItineraryId === id) clearPlan();
  };

  const openSavedItinerary = (id: string) => {
    const saved = savedItineraries.find((it) => it.id === id);
    if (!saved) return;
    const grouped = new Map<number, ItineraryDay>();
    saved.items.forEach((item) => {
      const day = grouped.get(item.day_number) ?? { day: item.day_number, area: item.area, items: [] };
      day.items.push({
        id: item.id,
        place_id: item.place_id,
        place: item.place,
        time: item.time,
        note: item.note,
        est_cost: item.est_cost,
      });
      grouped.set(item.day_number, day);
    });
    const days = Array.from(grouped.values()).sort((a, b) => a.day - b.day);
    for (let i = 1; i <= saved.days; i++) {
      if (!grouped.has(i)) days.splice(i - 1, 0, { day: i, area: saved.area === 'hoian' ? 'hoian' : 'danang', items: [] });
    }
    setSavedItineraryId(saved.id);
    setPlan({
      extraCost: saved.extra_cost ?? 0,
      params: {
        area: saved.area,
        days: saved.days,
        people: saved.people,
        budget: saved.budget,
        interests: saved.interests ?? [],
        startDate: saved.start_date ?? undefined,
        event: saved.event ?? undefined,
        weatherPreference: saved.weather === 'sunny' || saved.weather === 'rainy' || saved.weather === 'cloudy' ? saved.weather : undefined,
      },
      days,
    });
  };

  const clearPlan = () => {
    setPlan(null);
    setSavedItineraryId(null);
  };

  function pendingTrip(trip: SavedItinerary, days: ItineraryDay[]) {
    const items = days.flatMap(d => d.items.map((it, order_index) => ({
      ...it, day_number: d.day, area: it.place?.area ?? d.area, order_index,
    })));
    const total_cost = items.reduce((sum, it) => sum + it.est_cost, 0);
    return { ...trip, items, total_cost, pending: true };
  }
  const setExtraCost = (value: number) => {
    if (!plan) return;
    setPlan({ ...plan, extraCost: value });
    if (savedItineraryId && owner) setSavedItineraries(prev=>prev.map(t=>t.id===savedItineraryId ? {...t, extra_cost:value, pending:true}:t));
  };
  const editDays = (days: ItineraryDay[]) => {
    if (!plan) return;
    setPlan({ ...plan, days });
    if (!savedItineraryId || !owner) return;
    setSavedItineraries(prev => prev.map(t => t.id === savedItineraryId ? pendingTrip(t, days) : t));
  };
  const updateDay = (dayIndex: number, fn: (d: ItineraryDay) => ItineraryDay) => {
    if (plan) editDays(plan.days.map((d, i) => i === dayIndex ? fn(d) : d));
  };

  const moveItem = (dayIndex: number, index: number, dir: 'up' | 'down') =>
    updateDay(dayIndex, (d) => {
      const target = dir === 'up' ? index - 1 : index + 1;
      if (target < 0 || target >= d.items.length) return d;
      const times = d.items.map((it) => it.time);
      const items = [...d.items];
      [items[index], items[target]] = [items[target], items[index]];
      return { ...d, items: items.map((it, i) => ({ ...it, time: times[i] })) };
    });

  const removeItem = (dayIndex: number, index: number) =>
    updateDay(dayIndex, (d) => ({
      ...d,
      items: d.items
        .filter((_, i) => i !== index)
        .map((it, i) => ({ ...it, time: TIME_SLOTS[i] ?? it.time })),
    }));

  const addPlaceToDay = (dayIndex: number, place: Place) => {
    const prev = plan;
    if (!prev) {
      const newItem: ItineraryItem = {
        id: `${place.id}-${Date.now()}`,
        place_id: place.id,
        place,
        time: TIME_SLOTS[0],
        note: place.description,
        est_cost: place.avg_cost * 2,
      };
      const newDays: ItineraryDay[] = [{ day: 1, area: place.area, items: [newItem] }];
      const nextPlan: PlanState = {
        params: {
          area: place.area,
          days: 1,
          people: 2,
          interests: [place.category],
          budget: Math.max(1000000, place.avg_cost * 4),
        },
        days: newDays,
      };
      setPlan(nextPlan);
      if (user) void saveCurrentPlan(nextPlan).catch(() => Alert.alert('Vivu AI', 'Chưa thể đồng bộ. Hãy thử lưu lại khi có mạng.'));
      return;
    }

    const targetIdx = Math.min(Math.max(0, dayIndex), prev.days.length - 1);
    if (prev.days[targetIdx]?.items.some(item => item.place_id === place.id)) return;
    const nextDays = prev.days.map((d, i) =>
      i === targetIdx
        ? {
            ...d,
            items: [
              ...d.items,
              {
                id: `${place.id}-${Date.now()}`,
                place_id: place.id,
                place,
                time: TIME_SLOTS[d.items.length] ?? '21:00 - 22:00',
                note: place.description,
                est_cost: place.avg_cost * prev.params.people,
              },
            ],
          }
        : d
    );
    editDays(nextDays);
  };

  const regenerateDay = (dayIndex: number) => {
    if (!plan) return;
    const { params } = plan;
    const others = new Set<string>();
    plan.days.forEach((d, i) => {
      if (i !== dayIndex) d.items.forEach((it) => others.add(it.place_id));
    });
    const { area, pool } = poolFor(params, dayIndex, places);
    if (pool.length === 0) return;
    const fresh = buildDay(plan.days[dayIndex].day, area, pool, params, others);
    updateDay(dayIndex, () => fresh);
  };

  /**
   * Tự động tối ưu thứ tự các điểm trong ngày theo giờ mở cửa & khoảng cách gần nhau
   */
  const optimizeDay = (dayIndex: number) =>
    updateDay(dayIndex, (d) => {
      if (d.items.length <= 1) return d;
      const sorted = [...d.items].sort((a, b) => {
        const rangeA = a.place ? parseTimeRange(a.place.open_hours) : null;
        const rangeB = b.place ? parseTimeRange(b.place.open_hours) : null;
        // Ưu tiên điểm mở sớm lên trước, điểm mở chiều/tối (như thả hoa đăng 17:30) xuống cuối
        const startA = rangeA ? rangeA[0] : 420;
        const startB = rangeB ? rangeB[0] : 420;
        const endA = rangeA ? rangeA[1] : 1320;
        const endB = rangeB ? rangeB[1] : 1320;
        if (startA !== startB) return startA - startB;
        return endA - endB;
      });
      return {
        ...d,
        items: sorted.map((it, idx) => ({
          ...it,
          time: TIME_SLOTS[idx] ?? '21:00 - 22:00',
        })),
      };
    });

  return (
    <AppDataContext.Provider
      value={{
        syncState, retrySync, shareTrip, editDays, setExtraCost,
        favorites,
        isFavorite,
        toggleFavorite,
        weatherCondition,
        setWeatherCondition,
        liveWeather,
        isLiveWeather,
        refreshWeather,
        activeVisionSample,
        setActiveVisionSample,
        plan,
        savedItineraryId,
        savedItineraries,
        guestUsed,
        createPlan,
        saveCurrentPlan,
        deleteSavedItinerary,
        openSavedItinerary,
        clearPlan,
        moveItem,
        removeItem,
        addPlaceToDay,
        regenerateDay,
        optimizeDay,
        sim,
        setSim,
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
};

export const useAppData = () => useContext(AppDataContext);
