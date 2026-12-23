import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchItineraries, SavedItinerary, updateItinerary } from './aiApi';
import { apiRequest } from './api';

type Trip = SavedItinerary & { pending?: boolean };
export function useTripLibrary(owner?: string, online = false) {
  const [rows, setRows] = useState<Trip[]>([]);
  const [ready, setReady] = useState('');
  const [failed, setFailed] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [generation, reload] = useState(0);
  const [attempt, retry] = useState(0);
  const loaded = useRef('');
  const busy = useRef(false);
  const key = owner ? 'vivu.trips.2.' + owner : '';
  const saveRows = useCallback((change: (prev: Trip[]) => Trip[]) => {
    setRows(prev => change(prev));
  }, []);
  useEffect(() => {
    let active = true;
    async function load() {
      const changed = loaded.current !== key;
      if (changed) {
        setReady('');
        setRows([]);
        loaded.current = '';
      }
      setFailed(false);
      if (!key) return;
      let cache: Trip[] = [];
      try {
        const parsed = JSON.parse(await AsyncStorage.getItem(key) || '[]');
        if (Array.isArray(parsed)) cache = parsed.filter(t => t.user_id === owner);
      } catch { if (active) setStorageError(true); }
      if (!active) return;
      loaded.current = key;
      if (changed) setRows(prev => [...prev, ...cache.filter(t => !prev.some(p => p.id === t.id))]);
      setReady(key);
      if (!online) return;
      try {
        const list = await fetchItineraries();
        if (active) setRows(prev => {
          const local = prev.filter(t => t.pending || cache.some(c => c.id === t.id && c.pending) || !cache.some(c => c.id === t.id));
          return [...local, ...list.filter(t => !local.some(p => p.id === t.id))];
        });
      } catch { if (active) setFailed(true); }
    }
    void load();
    return () => { active = false; };
  }, [key, owner, online, generation]);

  useEffect(() => {
    if (!key || key !== ready) return;
    AsyncStorage.setItem(key, JSON.stringify(rows)).then(() => setStorageError(false), () => setStorageError(true));
  }, [key, ready, rows]);

  const dirty = rows.find(t => t.pending && t.user_id === owner);
  const sync = useCallback(async () => {
    if (!dirty) { if (failed) reload(n => n + 1); return !failed; }
    if (!online || busy.current || !key || key !== ready) return false;
    busy.current = true;
    try {
      const items = dirty.items.map(({ day_number, area, order_index, time, place_id, note, est_cost }) =>
        ({ day_number, area, order_index, time, place_id, note, est_cost }));
      await updateItinerary(dirty.id, { total_cost: dirty.total_cost, extra_cost: dirty.extra_cost ?? 0, items });
      setRows(prev => prev.map(t => t === dirty ? { ...t, pending: false } : t));
      setFailed(false);
      return true;
    } catch { setFailed(true); return false; }
    finally { busy.current = false; retry(n => n + 1); }
  }, [dirty, online, key, ready, failed]);
  useEffect(() => {
    if (!online || !key || key !== ready || (!dirty && !failed)) return;
    const timer = setTimeout(sync, failed ? 20000 : 550);
    return () => clearTimeout(timer);
  }, [dirty, online, failed, attempt, sync, key, ready]);
  const share = async (id: string, enabled: boolean) => {
    const result = await apiRequest<{share_key: string | null; share_base?: string}>('/itineraries/' + id + '/share', {
      method: 'POST', body: JSON.stringify({ enabled })
    });
    setRows(prev => prev.map(t => t.id === id ? { ...t, ...result } : t));
  };
  return { savedItineraries: ready === key && key ? rows : [], saveRows, share, sync,
    syncState: storageError ? 'storage' : failed || (key && !online) ? 'offline' : dirty ? 'pending' : 'ok' };
}
