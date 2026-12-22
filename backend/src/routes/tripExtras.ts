import { shareBase } from '../lib/deployment';
import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { asyncRoute, HttpError } from '../lib/http';
import { requireAuth } from '../middleware/auth';

export const extras = Router();
export type Details = { trip_id: string; start_date: string | null; interests: string[]; extra_cost: number; share_key: string | null };
export function extraCost(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 2147483647)
    throw new HttpError(400, 'Chi phí phát sinh không hợp lệ.');
  return value;
}
export function tripPreferences(body: Record<string, unknown>) {
  const date = body.start_date ?? null;
  const interests = body.interests ?? [];
  if (date !== null && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date))
    throw new HttpError(400, 'Ngày đi không hợp lệ.');
  if (!Array.isArray(interests) || interests.length > 30 || interests.some(i => typeof i !== 'string' || i.length > 80))
    throw new HttpError(400, 'Sở thích không hợp lệ.');
  return { extra_cost: extraCost(body.extra_cost ?? 0), start_date: date, interests: interests as string[] };
}
extras.get('/shared/:key', asyncRoute(async (req, res) => {
  const key = String(req.params.key);
  const [row] = await prisma.$queryRaw<Details[]>`SELECT * FROM vivu_private.trip_details WHERE share_key = ${key} AND share_expires_at > now()`;
  const trip = row && await prisma.itinerary.findUnique({ where: { id: row.trip_id },
    select: { title: true, items: { orderBy: [{ day_number: 'asc' }, { order_index: 'asc' }],
      select: { day_number: true, time: true, place: { select: { name: true, lat: true, lng: true } } } } } });
  if (!trip) throw new HttpError(404, 'Liên kết không còn hiệu lực.');
  const esc = (s: string) => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" });
  res.send(`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vivu AI</title>
    <style>body{font:16px/1.5 system-ui;background:#f0f6ff;color:#162945;margin:5vh auto;padding:18px;max-width:650px}article{background:white;border-radius:16px;margin:12px 0;padding:18px}a,b{color:#155cd0}a{display:block;font-size:20px;font-weight:600}</style>
    <b>VIVU AI · ${row.start_date || 'Lịch trình'}</b><h1>${esc(trip.title)}</h1>${trip.items.map(i =>
      `<article>Ngày ${i.day_number} · ${esc(i.time)}<a href="https://www.google.com/maps/search/?api=1&query=${i.place.lat},${i.place.lng}">${esc(i.place.name)}</a></article>`).join('')}</html>`);
}));
extras.post('/:id/share', requireAuth, asyncRoute(async (req, res) => {
  const id = String(req.params.id);
  if (typeof req.body?.enabled !== 'boolean') throw new HttpError(400, 'Thiếu trạng thái chia sẻ.');
  const key = req.body.enabled ? randomUUID() : null;
  const changed = await prisma.$executeRaw`INSERT INTO vivu_private.trip_details (trip_id, share_key, share_expires_at)
    SELECT id, ${key}::text, now()+interval '7 days' FROM public.itineraries WHERE id = ${id} AND user_id = ${res.locals.user.id}
    ON CONFLICT (trip_id) DO UPDATE SET share_key = EXCLUDED.share_key, share_expires_at = EXCLUDED.share_expires_at`;
  if (!changed) throw new HttpError(404, 'Không tìm thấy chuyến đi.');
  res.json({ success: true, data: { share_key: key, share_base: shareBase() } });
}));
extras.get('/mine/activity', requireAuth, asyncRoute(async (_req, res) => {
  const uid = res.locals.user.id;
  const data = await prisma.$queryRaw`SELECT x.*, a.reason, COALESCE(a.created_at,x.created_at) AS updated_at FROM (
    SELECT r.id, 'review' AS kind, p.name, r.status::text, r.created_at FROM reviews r JOIN places p ON p.id=r.place_id WHERE r.user_id=${uid}
    UNION ALL SELECT id,'suggestion',name,status::text,created_at FROM suggestions WHERE user_id=${uid}
    UNION ALL SELECT r.id,'report',p.name,r.status::text,r.created_at FROM reports r JOIN places p ON p.id=r.place_id WHERE r.user_id=${uid}
  ) x LEFT JOIN LATERAL (SELECT reason,created_at FROM vivu_private.admin_activity WHERE target_id=x.id ORDER BY id DESC LIMIT 1) a ON true
  ORDER BY updated_at DESC LIMIT 40`;
  res.json({ success: true, data });
}));

extras.get('/mine/lists', requireAuth, asyncRoute(async (_req,res) => {
  const rows = await prisma.$queryRaw<{name:string; entries:string[]}[]>`SELECT name, entries FROM vivu_private.user_lists WHERE user_id=${res.locals.user.id}`;
  res.json({success:true, data:Object.fromEntries(rows.map(r => [r.name,r.entries]))});
}));
extras.patch('/mine/lists', requireAuth, asyncRoute(async (req,res) => {
  const { name, add, remove } = req.body ?? {};
  if (typeof name !== 'string' || !/^(visited|folders|folder\..{1,36})$/.test(name) ||
      ![add,remove].every(a => Array.isArray(a) && a.length <= 1000 && a.every(v => typeof v === 'string' && v.length > 0 && v.length <= 120 && !v.includes('\0'))))
    throw new HttpError(400,'Danh sách không hợp lệ.');
  const uid = res.locals.user.id;
  const [row] = await prisma.$queryRaw<{entries:string[]}[]>`INSERT INTO vivu_private.user_lists AS l (user_id,name,entries)
    VALUES (${uid}, ${name}, ${add}::text[])
    ON CONFLICT (user_id,name) DO UPDATE SET entries=ARRAY(
      SELECT DISTINCT v FROM unnest(EXCLUDED.entries || l.entries) AS v
      WHERE NOT (v = ANY(${remove}::text[])) ORDER BY v)
    RETURNING entries`;
  res.json({success:true,data:row.entries});
}));
