import type { Request } from 'express';
import { security, adminSecret } from '../lib/security';
import { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma';
import { jwtSecret, publicUserSelect } from '../lib/auth';
import { asyncRoute, HttpError } from '../lib/http';

export const sessionCookie = 'vivu_session';
const cookieToken = (req: Request) => req.headers.cookie?.split(';').map(c=>c.trim()).find(c=>c.startsWith(sessionCookie+'='))?.slice(sessionCookie.length+1);
export const hasSession = (req:Request) => !!(req.headers.authorization || cookieToken(req));
export const requireAuth = asyncRoute(async (req, res, next) => {
  const match = /^Bearer (\S+)$/i.exec(req.headers.authorization || '');
  const token = match?.[1] ?? cookieToken(req);
  if (!match && token && !['GET','HEAD'].includes(req.method) && req.get('X-Vivu-Client') !== 'web')
    throw new HttpError(403,'Yêu cầu thiếu xác nhận từ ứng dụng.');
  if (!token) throw new HttpError(401, 'Vui lòng đăng nhập.');
  let id: string;
  const secret = jwtSecret();
  try {
    const payload = jwt.verify(token, secret, {
      algorithms: ['HS256'], issuer: 'vivu-api', audience: 'vivu-client',
    });
    if (typeof payload === 'string' || !payload.sub || !payload.jti || !payload.exp) throw new Error();
    id = payload.sub;
    res.locals.mfa = payload.mfa === true;
    res.locals.sessionId = payload.jti;
    res.locals.expires = payload.exp;
  } catch { throw new HttpError(401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'); }
  const [user,revoked] = await Promise.all([prisma.user.findUnique({where:{id},select:publicUserSelect}),security.revoked(res.locals.sessionId)]);
  if (revoked) throw new HttpError(401,'Phiên đăng nhập đã bị thu hồi.');
  if (!user) throw new HttpError(401, 'Tài khoản không tồn tại.');
  if (user.is_locked) throw new HttpError(403, 'Tài khoản đã bị khóa.');
  if (adminSecret(user) && !res.locals.mfa) throw new HttpError(401,'Vui lòng đăng nhập lại với mã xác thực admin.');
  res.locals.user = user;
  next();
});
export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (!res.locals.user) return next(new HttpError(401, 'Vui lòng đăng nhập.'));
  if (res.locals.user.role !== 'admin') return next(new HttpError(403, 'Chỉ quản trị viên được phép.'));
  next();
};
