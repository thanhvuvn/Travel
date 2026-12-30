import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import * as Location from 'expo-location';

export interface Coordinates {
  lat: number;
  lng: number;
}

type Fix = {coords: Coordinates | null; state: 'idle'|'loading'|'ready'|'denied'|'disabled'|'inaccurate'|'error'};
let fix: Fix = {coords:null,state:'idle'};
let pending: Promise<Coordinates | null> | undefined;
let generation = 0;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const snapshot = () => fix;
function publish(state: Fix['state'], coords: Coordinates | null = null) {
  fix = {state,coords};
  listeners.forEach(notify => notify());
  return coords;
}

function locate(prompt: boolean): Promise<Coordinates | null> {
  if (pending) return pending;
  const ticket = ++generation;
  const update = (state: Fix['state'], coords?: Coordinates) =>
    generation === ticket ? publish(state,coords) : null;
  pending = (async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const permission = prompt
        ? await Location.requestForegroundPermissionsAsync()
        : await Location.getForegroundPermissionsAsync();
      if (!permission.granted) return update(permission.status === 'denied' ? 'denied' : 'idle');
      if (!await Location.hasServicesEnabledAsync()) return update('disabled');
      if (!fix.coords) update('loading');
      const point = await Promise.race([
        Platform.OS === 'web'
          ? new Promise<GeolocationPosition>((resolve,reject) =>
            navigator.geolocation.getCurrentPosition(resolve,reject,{maximumAge:0,enableHighAccuracy:true,timeout:17000}))
          : Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High}),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Timeout')), 18000); }),
      ]);
      const {latitude:lat,longitude:lng,accuracy} = point.coords;
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(point.timestamp)
        || Date.now()-point.timestamp > 60000 || accuracy == null || accuracy > 150) return update('inaccurate');
      return update('ready',{lat,lng});
    } catch { return update('error'); }
    finally { clearTimeout(timer); if (generation === ticket) pending = undefined; }
  })();
  return pending;
}

const refreshLocation = () => locate(true);
let users = 0;
let stop: (() => void) | undefined;
export function useUserLocation() {
  const current = useSyncExternalStore(subscribe,snapshot,snapshot);
  useEffect(() => {
    if (++users === 1) {
      let interval: ReturnType<typeof setInterval> | undefined;
      const pause = () => {
        clearInterval(interval);
        generation++;
        pending = undefined;
        publish('idle');
      };
      const resume = () => {
        clearInterval(interval);
        void locate(false);
        interval = setInterval(() => { if (fix.coords) void locate(false); }, 60000);
      };
      const sub = AppState.addEventListener('change', state => {
        if (state === 'active') resume();
        else if (state === 'background') pause();
      });
      if (AppState.currentState !== 'background') resume();
      stop = () => { sub.remove(); pause(); };
    }
    return () => { if (--users === 0) stop?.(); };
  }, []);
  return {coords:current.coords, isLiveGps:!!current.coords, gpsState:current.state, refreshLocation};
}

export function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 1000)} m`;
  }
  return `${km.toFixed(1)} km`;
}
