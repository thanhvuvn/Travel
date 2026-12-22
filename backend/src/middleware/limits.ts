import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { asyncRoute, HttpError } from '../lib/http';
import { security } from '../lib/security';
import { requireAuth, hasSession } from './auth';
import type { RequestHandler } from 'express';

const message = {success:false,message:'Quá nhiều yêu cầu. Vui lòng thử lại sau.'};
export const limit = (count:number,minutes:number) => rateLimit({
  limit:count, windowMs:minutes*60000, standardHeaders:'draft-7',legacyHeaders:false,message,
});
export const optionalAuth: RequestHandler = (req,res,next) => hasSession(req) ? requireAuth(req,res,next) : next();
export const aiQuota = asyncRoute(async (req,res,next)=>{
  const uid = res.locals.user?.id;
  const who = uid ? 'account:'+uid : 'guest:'+ipKeyGenerator(req.ip || '127.0.0.1');
  const plan = req.path.toLowerCase().replace(/\/+$/,'') === '/plan';
  const amount = uid ? 100 : plan ? 2 : 15;
  const scope = !uid && plan ? 'plan' : 'general';
  if (!await security.reserve('ai:'+scope+':'+who, amount,86400))
    throw new HttpError(429,'Đã hết lượt AI trong 24 giờ. Vui lòng thử lại sau.');
  next();
});

