import { canRestoreSeed } from '../lib/deployment';
import { changes } from '../lib/changes';
import { storePhoto } from '../lib/placeImages';
import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { publicUserSelect } from '../lib/auth';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { asyncRoute, HttpError } from '../lib/http';

const router = Router();
router.use(requireAuth, requireAdmin);
router.get('/changes', changes(true));

router.post('/upload', asyncRoute(async (req, res) => {
  if (typeof req.body?.image !== 'string' || !req.body.image.startsWith('data:')) throw new HttpError(400, 'Thiếu tệp ảnh.');
  res.json({ success: true, data: { url: await storePhoto(req.body.image) } });
}));

router.get('/activity', asyncRoute(async (req, res) => {
  const before = String(req.query.before ?? '9223372036854775807');
  if (!/^[1-9]\d{0,18}$/.test(before) || BigInt(before) > 9223372036854775807n) throw new HttpError(400,'Mốc nhật ký không hợp lệ.');
  const data = await prisma.$queryRaw`SELECT id::text AS id, actor_id, actor_name, action, target_id,
    target_name, reason, created_at FROM vivu_private.admin_activity WHERE id < ${BigInt(before)} ORDER BY admin_activity.id DESC LIMIT 30`;
  res.json({ success: true, data });
}));

router.get('/map', asyncRoute(async (_req, res) => {
  const data = await prisma.place.findMany({
    select: { id: true, area: true, name: true, lat: true, lng: true, is_active: true, open_hours: true },
    orderBy: { name: 'asc' },
  });
  res.json({ success: true, data });
}));

router.get('/inbox', asyncRoute(async (_req, res) => {
  const [reviews, suggestions, reports, latest] = await Promise.all([
    prisma.review.count({ where: { status: 'pending' } }),
    prisma.placeSuggestion.count({ where: { status: 'pending' } }),
    prisma.placeReport.count({ where: { status: 'open' } }),
    prisma.placeSuggestion.findFirst({ where: { status: 'pending' }, orderBy: { created_at: 'desc' }, select: { id: true, name: true } }),
  ]);
  res.json({ success: true, data: { reviews, suggestions, reports, latest, canRestore: canRestoreSeed() } });
}));

const sorting: Record<string, Prisma.PlaceOrderByWithRelationInput> = {
  default: { created_at: 'desc' }, rating_desc: { rating: 'desc' }, cost_asc: { avg_cost: 'asc' },
  cost_desc: { avg_cost: 'desc' }, name_asc: { name: 'asc' },
};
router.get('/list/:kind', asyncRoute(async (req, res) => {
  const { q = '', area = 'all', status = 'all', sort = 'default', history } = req.query;
  const page = Number(req.query.page ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 || typeof q !== 'string' || q.length > 200 ||
      typeof sort !== 'string' || !Object.hasOwn(sorting, sort) || !['all','danang','hoian'].includes(String(area)) ||
      !['all','active','inactive','locked'].includes(String(status))) throw new HttpError(400, 'Bộ lọc không hợp lệ.');
  const paging = { take: 10, skip: (page - 1) * 10 };
  const orderBy = [{ created_at: 'desc' as const }, { id: 'desc' as const }];
  const search = { contains: q.trim(), mode: 'insensitive' as const };
  const send = (rows: unknown[], total: number, counts = {}) => res.json({ success: true, data: { rows, total, counts } });
  const statusFilter = history === 'true' ? { not: 'pending' as const } : 'pending' as const;
  switch (req.params.kind) {
    case 'places': {
      const where: Prisma.PlaceWhereInput = {
        ...(area === 'danang' || area === 'hoian' ? { area } : {}),
        ...(status === 'all' ? {} : { is_active: status === 'active' }),
        ...(q.trim() ? { OR: [{ name: search }, { tags: { has: q.trim() } }] } : {}),
      };
      const [rows, total, all, active, danang] = await Promise.all([
        prisma.place.findMany({ ...paging, where, orderBy: [sorting[sort], { id: 'asc' }] }),
        prisma.place.count({ where }), prisma.place.count(), prisma.place.count({ where: { is_active: true } }),
        prisma.place.count({ where: { area: 'danang' } }),
      ]);
      send(rows, total, { all, active, danang });
      break;
    }
    case 'users': {
      const where: Prisma.UserWhereInput = {
        ...(status !== 'all' ? { is_locked: status === 'locked' } : {}),
        ...(q.trim() ? { OR: [{ name: search }, { email: search }] } : {}),
      };
      const [rows, total, all, locked, admins] = await Promise.all([
        prisma.user.findMany({ ...paging, where, select: publicUserSelect, orderBy }),
        prisma.user.count({ where }), prisma.user.count(), prisma.user.count({ where: { is_locked: true } }),
        prisma.user.count({ where: { role: 'admin' } }),
      ]);
      send(rows, total, { all, locked, admins });
      break;
    }
    case 'reviews': {
      const where = { status: statusFilter };
      const [rows, total] = await Promise.all([
        prisma.review.findMany({ ...paging, where, orderBy, include: { place: { select: { name: true, is_active: true } } } }),
        prisma.review.count({ where }),
      ]);
      send(rows, total);
      break;
    }
    case 'suggestions': {
      const where = { status: statusFilter };
      const [rows, total] = await Promise.all([
        prisma.placeSuggestion.findMany({ ...paging, where, orderBy }), prisma.placeSuggestion.count({ where }),
      ]);
      send(rows, total);
      break;
    }
    case 'reports': {
      const where = { status: history === 'true' ? { not: 'open' as const } : 'open' as const };
      const [rows, total] = await Promise.all([
        prisma.placeReport.findMany({ ...paging, where, orderBy, include: { place: { select: { name: true, is_active: true } } } }),
        prisma.placeReport.count({ where }),
      ]);
      send(rows, total);
      break;
    }
    default: throw new HttpError(404, 'Danh sách không tồn tại.');
  }
}));
export default router;
