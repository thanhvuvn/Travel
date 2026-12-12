import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { asyncRoute, HttpError } from '../lib/http';
import { requireAuth } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

/** GET /api/favorites - Lấy danh sách địa điểm yêu thích của user */
router.get(
  '/',
  asyncRoute(async (_req, res) => {
    const favorites = await prisma.favorite.findMany({
      where: { user_id: res.locals.user.id },
      orderBy: { created_at: 'desc' },
      include: { place: true },
    });
    res.json({ success: true, data: favorites });
  })
);

/** POST /api/favorites - Thêm địa điểm vào danh sách yêu thích */
router.post(
  '/',
  asyncRoute(async (req, res) => {
    const placeId = typeof req.body?.place_id === 'string' ? req.body.place_id.trim() : '';
    if (!placeId) throw new HttpError(400, 'place_id là bắt buộc.');

    const place = await prisma.place.findFirst({ where: { id: placeId, is_active: true } });
    if (!place) throw new HttpError(404, 'Không tìm thấy địa điểm.');

    const favorite = await prisma.favorite.upsert({
      where: { user_id_place_id: { user_id: res.locals.user.id, place_id: placeId } },
      update: {},
      create: { user_id: res.locals.user.id, place_id: placeId },
      include: { place: true },
    });

    res.status(201).json({ success: true, data: favorite });
  })
);

/** DELETE /api/favorites/:placeId - Bỏ yêu thích địa điểm */
router.delete(
  '/:placeId',
  asyncRoute(async (req, res) => {
    const placeId = typeof req.params.placeId === 'string' ? req.params.placeId.trim() : '';
    if (!placeId) throw new HttpError(400, 'placeId không hợp lệ.');

    await prisma.favorite.deleteMany({
      where: { user_id: res.locals.user.id, place_id: placeId },
    });
    res.json({ success: true, data: { removed: true, place_id: placeId } });
  })
);

export default router;
