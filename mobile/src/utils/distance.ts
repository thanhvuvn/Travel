import { useCallback, useEffect, useState } from 'react';

export interface Coordinates {
  lat: number;
  lng: number;
}

/**
 * Tính khoảng cách giữa 2 toạ độ GPS bằng công thức Haversine (km)
 */
export function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Bán kính Trái Đất (km)
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) *
      Math.cos(deg2rad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function deg2rad(deg: number): number {
  return deg * (Math.PI / 180);
}

/** Tọa độ trung tâm Đà Nẵng (chỉ dùng làm điểm neo dự phòng khi thiết bị chưa cấp quyền GPS) */
export const DANANG_DEFAULT_CENTER: Coordinates = { lat: 16.068, lng: 108.2215 };

let cachedLiveCoords: Coordinates | null = null;

/**
 * Hook lấy tọa độ GPS thật từ trình duyệt / thiết bị (Geolocation API).
 * Tự động fallback về trung tâm Đà Nẵng nếu chưa cấp quyền hoặc không hỗ trợ.
 */
export function useUserLocation() {
  const [coords, setCoords] = useState<Coordinates>(cachedLiveCoords ?? DANANG_DEFAULT_CENTER);
  const [isLiveGps, setIsLiveGps] = useState<boolean>(cachedLiveCoords !== null);
  const [gpsDenied, setGpsDenied] = useState<boolean>(false);

  const refreshLocation = useCallback(() => {
    const geo = (
      globalThis as unknown as {
        navigator?: {
          geolocation?: {
            getCurrentPosition: (
              success: (pos: { coords: { latitude: number; longitude: number } }) => void,
              error?: (err: { code?: number }) => void,
              options?: { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number }
            ) => void;
          };
        };
      }
    ).navigator?.geolocation;

    if (!geo) return;

    const onSuccess = (pos: { coords: { latitude: number; longitude: number } }) => {
      const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      cachedLiveCoords = next;
      setCoords(next);
      setIsLiveGps(true);
      setGpsDenied(false);
    };

    geo.getCurrentPosition(
      onSuccess,
      (err) => {
        if (err?.code === 1) {
          setGpsDenied(true);
          return;
        }
        // Trên PC/Laptop không có chip GPS, highAccuracy có thể timeout -> thử lại bằng định vị Wi-Fi/mạng
        geo.getCurrentPosition(
          onSuccess,
          () => {},
          { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
        );
      },
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 60000 }
    );
  }, []);

  useEffect(() => {
    refreshLocation();
  }, [refreshLocation]);

  return { coords, isLiveGps, gpsDenied, refreshLocation };
}

export function formatDistance(km: number): string {
  if (km < 1) {
    return `${Math.round(km * 1000)}m`;
  }
  return `${km.toFixed(1)}km`;
}
