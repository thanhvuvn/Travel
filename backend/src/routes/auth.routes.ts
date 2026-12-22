import { OAuth2Client } from 'google-auth-library';
import type { Request, Response } from 'express';
import { sessionCookie } from '../middleware/auth';
import { security, verifyAdminFactor } from '../lib/security';
import crypto from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { publicUserSelect, signToken } from '../lib/auth';
import { asyncRoute, HttpError } from '../lib/http';
import { requireAuth } from '../middleware/auth';

const router = Router();
const cookieOptions = {httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax' as const,path:'/api'};
async function startSession(req:Request,res:Response,user:{id:string;role:string},status=200) {
  const mfa = await verifyAdminFactor(user,req.body?.otp);
  const token=signToken(user.id,mfa);
  const web=req.get('X-Vivu-Client')==='web';
  if(web) res.cookie(sessionCookie,token,{...cookieOptions,maxAge:86400000});
  res.status(status).json({success:true,data:web?{user}:{user,token}});
}
router.post('/logout',requireAuth,asyncRoute(async (_req,res)=>{
  await security.revoke(res.locals.sessionId,res.locals.expires);
  res.clearCookie(sessionCookie,cookieOptions);
  res.json({success:true,data:{signedOut:true}});
}));
function credentials(body: any) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.password;
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Email không hợp lệ.');
  if (typeof password !== 'string' || password.length < 6 || Buffer.byteLength(password) > 72)
    throw new HttpError(400, 'Mật khẩu cần ít nhất 6 ký tự và tối đa 72 bytes.');
  return { email, password };
}
router.post('/register', asyncRoute(async (req, res) => {
  const { email, password } = credentials(req.body);
  if (password.length<8) throw new HttpError(400,'Mật khẩu mới cần ít nhất 8 ký tự.');
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (name.length < 2 || name.length > 100) throw new HttpError(400, 'Họ tên cần từ 2 đến 100 ký tự.');
  if (await prisma.user.findUnique({ where: { email } })) throw new HttpError(409, 'Email đã được sử dụng.');
  const user = await prisma.user.create({
    data: { name, email, password_hash: await bcrypt.hash(password, 12) }, select: publicUserSelect,
  });
  await startSession(req,res,user,201);
}));
router.post('/login', asyncRoute(async (req, res) => {
  const { email, password } = credentials(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !await bcrypt.compare(password, user.password_hash)) throw new HttpError(401, 'Email hoặc mật khẩu không đúng.');
  if (user.is_locked) throw new HttpError(403, 'Tài khoản đã bị khóa.');
  const { password_hash: _password, ...profile } = user;
  await startSession(req,res,profile);
}));

interface GoogleProfile {
  email: string;
  name: string;
}

const google = new OAuth2Client();
async function verifyGoogleCredentials(idToken:string):Promise<GoogleProfile>{
  const audience=(process.env.GOOGLE_CLIENT_ID||'').split(',').map(s=>s.trim()).filter(Boolean);
  if(!idToken || idToken.length>8192) throw new HttpError(400,'Thiếu Google ID token.');
  if(!audience.length) throw new HttpError(503,'Chưa cấu hình Google Client ID.');
  const ticket=await google.verifyIdToken({idToken,audience}).catch(()=>null);
  const info=ticket?.getPayload();
  if(!info?.email_verified || !info.email || !info.sub) throw new HttpError(401,'Không xác minh được tài khoản Google.');
  return {email:info.email.trim().toLowerCase(),name:(info.name||info.email.split('@')[0]).slice(0,100)};
}

async function upsertGoogleUser(profile: GoogleProfile) {
  let user = await prisma.user.findUnique({ where: { email: profile.email }, select: publicUserSelect });
  if (!user) {
    user = await prisma.user.create({
      data: {
        name: profile.name.length >= 2 ? profile.name : 'Du khách Google',
        email: profile.email,
        password_hash: `!google!${crypto.randomBytes(32).toString('hex')}`,
      },
      select: publicUserSelect,
    });
  } else if (user.is_locked) {
    throw new HttpError(403, 'Tài khoản đã bị khóa.');
  }
  return user;
}

async function verifySupabasePkceCode(authCode:string,codeVerifier:string):Promise<GoogleProfile>{
  const url=(process.env.SUPABASE_AUTH_URL || process.env.SUPABASE_URL || '').replace(/\/$/,'');
  const key=process.env.SUPABASE_PUBLISHABLE_KEY;
  if(!key || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) throw new HttpError(503,'Chưa cấu hình Supabase Auth trên máy chủ.');
  if(!/^[a-zA-Z0-9_-]{20,128}$/.test(authCode)||!/^[a-zA-Z0-9._~-]{43,128}$/.test(codeVerifier))
    throw new HttpError(400,'Mã xác thực PKCE không hợp lệ.');
  const response=await fetch(url+'/auth/v1/token?grant_type=pkce',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{apikey:key,'Content-Type':'application/json'},
    body:JSON.stringify({auth_code:authCode,code_verifier:codeVerifier})
  });
  if(!response.ok) throw new HttpError(401,'Mã Google không hợp lệ hoặc đã hết hạn.');
  const {user}=await response.json() as {user?:{email?:string;email_confirmed_at?:string;app_metadata?:{provider?:string};user_metadata?:{full_name?:string}}};
  if(user?.app_metadata?.provider!=='google'||!user.email_confirmed_at||!user.email) throw new HttpError(401,'Chưa xác thực email Google.');
  return {email:user.email.trim().toLowerCase(),name:String(user.user_metadata?.full_name||user.email.split('@')[0]).slice(0,100)};
}

router.post('/google', asyncRoute(async (req, res) => {
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  const authCode = typeof req.body?.authCode === 'string' ? req.body.authCode.trim() : '';
  const codeVerifier = typeof req.body?.codeVerifier === 'string' ? req.body.codeVerifier.trim() : '';

  const profile =
    authCode && codeVerifier
      ? await verifySupabasePkceCode(authCode, codeVerifier)
      : await verifyGoogleCredentials(idToken);
  const user = await upsertGoogleUser(profile);
  await startSession(req,res,user);
}));

router.get('/me', requireAuth, (_req,res)=>{ res.json({success:true,data:res.locals.user}); });
export default router;
