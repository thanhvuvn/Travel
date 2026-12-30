import { useEffect } from 'react';
import { AppState } from 'react-native';
import { apiRequest } from './api';

export function useLiveChanges(path: string, enabled: boolean, refresh: () => Promise<void> | void) {
  useEffect(() => {
    if (!enabled) return;
    let current: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let version = '';
    let retry = 1000;
    async function listen() {
      const request = new AbortController();
      current = request;
      try {
        const result = await apiRequest<{version: string}>(path + '?since=' + version, {
          timeoutMs: 30000, signal: request.signal,
        });
        if (request.signal.aborted) return;
        if (result.version !== version) await refresh();
        if (request.signal.aborted) return;
        version = result.version;
        retry = 1000;
        timer = setTimeout(listen, 250);
      } catch {
        if (request.signal.aborted) return;
        timer = setTimeout(listen, retry);
        retry = Math.min(30000, retry * 2);
      }
    }
    function stop() {
      current?.abort();
      clearTimeout(timer);
    }
    const sub = AppState.addEventListener('change', state => {
      stop();
      if (state === 'active') void listen();
    });
    if (!AppState.currentState || AppState.currentState === 'active') void listen();
    return () => { stop(); sub.remove(); };
  }, [path, enabled, refresh]);
}
