import { useLiveChanges } from './useLiveChanges';
import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL, apiRequest, currentSession, checkTransport } from './api';
import { ManagedUser, Place, PlaceReport, PlaceSuggestion, Review } from '../types';

type Kind = 'places' | 'users' | 'reports' | 'reviews' | 'suggestions' | 'overview';
type Related = { place: Pick<Place, 'name' | 'is_active'> };
type Page = { rows: unknown[]; total: number; counts: Record<string, number> };
export type Inbox = { canRestore?: boolean; reviews: number; suggestions: number; reports: number; latest?: { id: string; name: string } };
export type Activity = { id: string; actor_id: string; actor_name: string; action: string; target_id: string; target_name: string; reason?: string; created_at: string };
const zero: Inbox = { reviews: 0, suggestions: 0, reports: 0 };

export function useAdminData(kind: Kind, page: number, filters: Record<string, string>, changePage: (n: number) => void) {
  const [version, bump] = useState(0);
  const [inbox, setInbox] = useState<Inbox>();
  const [inboxError, setInboxError] = useState(false);
  const [result, setResult] = useState<{ key: string; data?: Page; error?: string }>();
  const query = new URLSearchParams(filters).toString();
  const base = '/admin/list/' + kind + '?' + query + '&page=';
  const key = base + page;
  const refresh = useCallback(() => bump(v => v + 1), []);
  useLiveChanges('/admin/changes', true, refresh);

  useEffect(() => {
    let active = true;
    const update = async () => {
      try {
        const data = await apiRequest<Inbox>('/admin/inbox');
        if (active) { setInbox(data); setInboxError(false); }
      } catch { if (active) setInboxError(true); }
    };
    void update();
    const timer = setInterval(() => {
      if (kind === 'reviews' || kind === 'suggestions' || kind === 'reports') bump(n => n + 1);
      else void update();
    }, 60000);
    return () => { active = false; clearInterval(timer); };
  }, [version, kind]);

  useEffect(() => {
    if (kind === 'overview') return;
    let active = true;
    const timer = setTimeout(() => {
      apiRequest<Page>(base + page).then(data => {
        if (!active) return;
        if (page > 1 && !data.rows.length && page > Math.ceil(data.total / 10)) {
          changePage(Math.max(1, Math.ceil(data.total / 10)));
        } else setResult({ key, data });
      }).catch(e => { if (active) setResult({ key, error: e.message }); });
    }, filters.q ? 240 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [base, page, key, kind, filters.q, changePage, version]);

  const current = result?.key === key ? result : undefined;
  const data = current?.data;
  const rows = data?.rows ?? [];
  const write = async (path: string, method: string, body?: object) => {
    await apiRequest(path, { method, body: JSON.stringify(body) });
    refresh();
  };
  return {
    refresh, inbox: inbox ?? zero, inboxReady: !!inbox, inboxError, counts: data?.counts ?? {}, size: data?.total ?? 0,
    error: current?.error, isLoading: kind !== 'overview' && !current,
    places: (kind === 'places' ? rows : []) as Place[],
    accounts: (kind === 'users' ? rows : []) as ManagedUser[],
    queueReviews: (kind === 'reviews' ? rows : []) as (Review & Related)[],
    queueSuggestions: (kind === 'suggestions' ? rows : []) as PlaceSuggestion[],
    queueReports: (kind === 'reports' ? rows : []) as (PlaceReport & Related)[],
    async exportPlaces() {
      const all: Place[] = [];
      for (let n = 1; ; n++) {
        const batch = await apiRequest<Page>(base + n);
        all.push(...batch.rows as Place[]);
        if (!batch.rows.length || all.length >= batch.total) return all;
      }
    },
    addPlace: (body: object) => write('/places', 'POST', body),
    updatePlace: (id: string, body: object) => write('/places/' + id, 'PUT', body),
    deletePlace: (id: string) => write('/places/' + id, 'DELETE'),
    togglePlaceActive: (place: Place) => write('/places/' + place.id + '/toggle', 'PATCH', { is_active: !place.is_active }),
    toggleUserLock: (user: ManagedUser) => write('/users/' + user.id + '/lock', 'PATCH', { is_locked: !user.is_locked }),
    setReviewStatus: (id: string, status: string, reason?: string) => write('/reviews/' + id + '/status', 'PATCH', { status, reason }),
    deleteReview: (id: string) => write('/reviews/' + id, 'DELETE'),
    approveSuggestion: (id: string) => write('/suggestions/' + id + '/approve', 'PATCH'),
    rejectSuggestion: (id: string, reason: string) => write('/suggestions/' + id + '/reject', 'PATCH', { reason }),
    resolveReport: (id: string, confirmClosed: boolean) => write('/reports/' + id + '/resolve', 'PATCH', { confirmClosed }),
    async resetPlacesToDefault() {
      const data = await apiRequest<{ restored_count: number }>('/places/reset-seed', { method: 'POST' });
      refresh();
      return data.restored_count;
    },
  };
}

export async function uploadPhoto(image: string, progress: (n: number) => void) {
  checkTransport();
  const token = currentSession();
  if (!token) throw new Error('Vui lòng đăng nhập lại.');
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', API_BASE_URL + '/admin/upload');
    xhr.timeout = 35000;
    if (token === 'cookie') {
      xhr.withCredentials = true;
      xhr.setRequestHeader('X-Vivu-Client','web');
    } else xhr.setRequestHeader('Authorization', 'Bearer ' + token);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.upload.onprogress = e => { if (e.lengthComputable) progress(Math.min(99, Math.round(e.loaded * 100 / e.total))); };
    xhr.onerror = xhr.ontimeout = () => reject(new Error('Không tải được ảnh. Kiểm tra kết nối.'));
    xhr.onload = () => {
      try {
        const result = JSON.parse(xhr.responseText);
        if (!result.success || !result.data?.url) return reject(new Error(result.message || 'Không thể lưu ảnh.'));
        progress(100);
        resolve(result.data.url);
      } catch { reject(new Error('Máy chủ trả về phản hồi không hợp lệ.')); }
    };
    xhr.send(JSON.stringify({ image }));
  });
}
