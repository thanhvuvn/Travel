import { shareBase } from '../lib/deployment';
import { extras, Details, tripPreferences, extraCost } from './tripExtras';
import { Router } from 'express';
import { Area, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { asyncRoute, HttpError } from '../lib/http';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(extras);
router.use(requireAuth);

interface RawItemInput {
  day_number: number;
  area: Area;
  order_index: number;
  time: string;
  place_id: string;
  note: string;
  est_cost: number;
}

function validateItems(rawItems: unknown): RawItemInput[] {
  if (!Array.isArray(rawItems) || rawItems.length > 100) {
    throw new HttpError(400, 'Danh sách điểm dừng không hợp lệ.');
  }
  return rawItems.map((raw, idx) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new HttpError(400, `Điểm dừng thứ ${idx + 1} không hợp lệ.`);
    }
    const item = raw as Record<string, unknown>;
    const dayNumber = Number(item.day_number);
    if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 7) {
      throw new HttpError(400, `day_number ở điểm ${idx + 1} không hợp lệ.`);
    }
    const area = String(item.area);
    if (!['danang', 'hoian'].includes(area)) {
      throw new HttpError(400, `area ở điểm ${idx + 1} phải là danang hoặc hoian.`);
    }
    const orderIndex = item.order_index !== undefined ? Number(item.order_index) : idx;
    if (!Number.isInteger(orderIndex) || orderIndex < 0) {
      throw new HttpError(400, `order_index ở điểm ${idx + 1} không hợp lệ.`);
    }
    const time = typeof item.time === 'string' ? item.time.trim() : '';
    const placeId = typeof item.place_id === 'string' ? item.place_id.trim() : '';
    if (!time || !placeId) {
      throw new HttpError(400, `time và place_id ở điểm ${idx + 1} là bắt buộc.`);
    }
    const note = typeof item.note === 'string' ? item.note.trim().slice(0, 2000) : '';
    const estCost = Number(item.est_cost ?? 0);
    if (!Number.isFinite(estCost) || estCost < 0) {
      throw new HttpError(400, `est_cost ở điểm ${idx + 1} không hợp lệ.`);
    }
    return {
      day_number: dayNumber,
      area: area as Area,
      order_index: orderIndex,
      time,
      place_id: placeId,
      note,
      est_cost: Math.round(estCost),
    };
  });
}

async function assertPlacesExist(items: RawItemInput[]) {
  if (!items.length) return;
  const uniqueIds = [...new Set(items.map((it) => it.place_id))];
  const found = await prisma.place.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true },
  });
  if (found.length !== uniqueIds.length) {
    throw new HttpError(400, 'Có địa điểm không tồn tại trong hệ thống.');
  }
}

const itineraryInclude = {
  items: {
    orderBy: [{ day_number: 'asc' as const }, { order_index: 'asc' as const }],
    include: { place: true },
  },
};

/** GET /api/itineraries - Lấy danh sách lịch trình đã lưu của user */
router.get(
  '/',
  asyncRoute(async (_req, res) => {
    const data = await prisma.itinerary.findMany({
      where: { user_id: res.locals.user.id },
      orderBy: { created_at: 'desc' },
      include: itineraryInclude,
    });
    const details = await prisma.$queryRaw<Details[]>`SELECT d.trip_id,d.start_date,d.interests,d.extra_cost,CASE WHEN d.share_expires_at>now() THEN d.share_key END AS share_key FROM vivu_private.trip_details d JOIN public.itineraries i ON d.trip_id=i.id WHERE i.user_id=${res.locals.user.id}`;
    const byId = new Map(details.map(d => [d.trip_id,d]));
    const share_base = shareBase();
    res.json({ success: true, data: data.map(t => ({ ...t, ...byId.get(t.id), share_base })) });
  })
);

/** POST /api/itineraries - Lưu lịch trình mới */
router.post(
  '/',
  asyncRoute(async (req, res) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      throw new HttpError(400, 'Dữ liệu lịch trình không hợp lệ.');
    }
    const body = req.body as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const area = String(body.area ?? 'danang');
    const days = Number(body.days ?? 1);
    const people = Number(body.people ?? 2);
    const budget = Number(body.budget ?? 3000000);
    const totalCost = Number(body.total_cost ?? 0);

    if (!title || title.length > 200) throw new HttpError(400, 'Tiêu đề lịch trình không hợp lệ.');
    if (!['danang', 'hoian', 'both'].includes(area)) throw new HttpError(400, 'Khu vực không hợp lệ.');
    if (!Number.isInteger(days) || days < 1 || days > 7) throw new HttpError(400, 'Số ngày không hợp lệ.');
    if (!Number.isInteger(people) || people < 1 || people > 50) throw new HttpError(400, 'Số người không hợp lệ.');
    if (!Number.isFinite(budget) || budget < 0) throw new HttpError(400, 'Ngân sách không hợp lệ.');
    if (!Number.isFinite(totalCost) || totalCost < 0) throw new HttpError(400, 'Tổng chi phí không hợp lệ.');

    const items = validateItems(body.items ?? []);
    await assertPlacesExist(items);

    const prefs = tripPreferences(body);
    const created = await prisma.$transaction(async tx => {
      const trip = await tx.itinerary.create({
        data: {
          user_id: res.locals.user.id,
          title,
          area,
          days,
          people,
          budget: Math.round(budget),
          total_cost: Math.round(totalCost),
          event: typeof body.event === 'string' ? body.event.trim() : null,
          weather: typeof body.weather === 'string' ? body.weather.trim() : null,
          items: { create: items },
        },
        include: itineraryInclude,
      });

      await tx.$executeRaw`INSERT INTO vivu_private.trip_details (trip_id,start_date,interests,extra_cost) VALUES (${trip.id},${prefs.start_date},${prefs.interests}::text[],${prefs.extra_cost})`;
      return { ...trip, ...prefs };
    });
    res.status(201).json({ success: true, data: created });
  })
);

/** PUT /api/itineraries/:id - Cập nhật lịch trình (đổi thứ tự, xóa/thêm điểm, đổi tên) */
router.put(
  '/:id',
  asyncRoute(async (req, res) => {
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    const existing = await prisma.itinerary.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Không tìm thấy lịch trình.');
    if (existing.user_id !== res.locals.user.id) {
      throw new HttpError(403, 'Bạn không có quyền sửa lịch trình này.');
    }

    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      throw new HttpError(400, 'Dữ liệu cập nhật không hợp lệ.');
    }
    const body = req.body as Record<string, unknown>;
    const updateData: Prisma.ItineraryUpdateInput = {};

    if (body.title !== undefined) {
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      if (!title || title.length > 200) throw new HttpError(400, 'Tiêu đề lịch trình không hợp lệ.');
      updateData.title = title;
    }
    if (body.total_cost !== undefined) {
      const totalCost = Number(body.total_cost);
      if (!Number.isFinite(totalCost) || totalCost < 0) throw new HttpError(400, 'Tổng chi phí không hợp lệ.');
      updateData.total_cost = Math.round(totalCost);
    }

    const items = body.items !== undefined ? validateItems(body.items) : undefined;
    if (items) await assertPlacesExist(items);

    const updated = await prisma.$transaction(async (tx) => {
      if (body.extra_cost !== undefined) {
        const extra = extraCost(body.extra_cost);
        await tx.$executeRaw`INSERT INTO vivu_private.trip_details(trip_id,extra_cost) VALUES (${id},${extra})
          ON CONFLICT (trip_id) DO UPDATE SET extra_cost=EXCLUDED.extra_cost`;
      }
      if (items) {
        await tx.itineraryItem.deleteMany({ where: { itinerary_id: existing.id } });
        if (items.length > 0) {
          await tx.itineraryItem.createMany({
            data: items.map((it) => ({ ...it, itinerary_id: existing.id })),
          });
        }
        if (updateData.total_cost === undefined) {
          updateData.total_cost = items.reduce((sum, it) => sum + it.est_cost, 0);
        }
      }
      return tx.itinerary.update({
        where: { id: existing.id },
        data: updateData,
        include: itineraryInclude,
      });
    });

    res.json({ success: true, data: updated });
  })
);

/** DELETE /api/itineraries/:id - Xóa lịch trình (tự cascade itinerary_items) */
router.delete(
  '/:id',
  asyncRoute(async (req, res) => {
    const id = typeof req.params.id === 'string' ? req.params.id : '';
    const existing = await prisma.itinerary.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Không tìm thấy lịch trình.');
    if (existing.user_id !== res.locals.user.id) {
      throw new HttpError(403, 'Bạn không có quyền xóa lịch trình này.');
    }

    await prisma.itinerary.delete({ where: { id: existing.id } });
    res.json({ success: true, data: { deleted: true, id: existing.id } });
  })
);

export default router;
