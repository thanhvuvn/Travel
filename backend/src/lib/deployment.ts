import { networkInterfaces } from 'node:os';

export function canRestoreSeed() {
  const local = (value?: string) => {
    try {
      const url = new URL(value || '');
      return ['postgres:', 'postgresql:'].includes(url.protocol) && ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
    } catch { return false; }
  };
  return process.env.NODE_ENV !== 'production' && local(process.env.DATABASE_URL) && local(process.env.DIRECT_URL || process.env.DATABASE_URL);
}

export function lanOrigins(port: number) {
  if (process.env.NODE_ENV === 'production') return [];
  return Object.values(networkInterfaces()).flat()
    .filter(i => i && !i.internal && i.family === 'IPv4' && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))
    .map(i => 'http://' + i!.address + ':' + port);
}

export function shareBase() {
  const configured = process.env.PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  const origin = lanOrigins(Number(process.env.PORT) || 4000)[0];
  return origin ? origin + '/api' : undefined;
}
