import helmet from 'helmet';
import { changes } from './lib/changes';
import { limit } from './middleware/limits';
import { lanOrigins } from './lib/deployment';
import adminRouter from './routes/admin.routes';
import { uploadDir } from './lib/placeImages';
import express from 'express';
import cors from 'cors';
import authRouter from './routes/auth.routes';
import placesRouter from './routes/places.routes';
import usersRouter from './routes/users.routes';
import aiRouter from './routes/ai.routes';
import itinerariesRouter from './routes/itineraries.routes';
import favoritesRouter from './routes/favorites.routes';
import { errorHandler, HttpError } from './lib/http';
import reviewsRouter from './routes/reviews.routes';
import suggestionsRouter from './routes/suggestions.routes';
import reportsRouter from './routes/reports.routes';
import statsRouter from './routes/stats.routes';

const app = express();
const production = process.env.NODE_ENV === 'production';
// Use one hop only when the service is reachable exclusively through the platform proxy.
const proxy = process.env.TRUSTED_PROXY;
if (proxy) app.set('trust proxy', proxy === '1' ? 1 : proxy);
app.disable('x-powered-by');
app.use(helmet({
  crossOriginResourcePolicy:{policy:'cross-origin'},crossOriginOpenerPolicy:{policy:'same-origin-allow-popups'},
  strictTransportSecurity:production ? {maxAge:31536000} : false,
  contentSecurityPolicy:{directives:{defaultSrc:["'none'"],frameAncestors:["'none'"],upgradeInsecureRequests:production?[]:null}},
}));
app.use((req,res,next)=>{
  if (production && !req.secure) return next(new HttpError(403,'Yêu cầu HTTPS.'));
  res.set('Cache-Control','no-store');
  next();
});

const origins = (process.env.CORS_ORIGINS || (production ? '' : 'http://localhost:8081,http://localhost:19006')).split(',').map(v => v.trim());
if (!production && !process.env.CORS_ORIGINS) origins.push(...lanOrigins(8081), ...lanOrigins(8082), 'http://localhost:8082');
app.use(cors({ credentials:true, origin(origin, callback) {
  if (!origin || origins.includes(origin)) callback(null, true);
  else callback(new HttpError(403, 'Origin không được phép.'));
} }));
app.use('/api',limit(450,1));
app.get('/api/changes', changes(false));
app.use(['/api/auth/login','/api/auth/google'],limit(15,15));
app.use('/api/auth/register',limit(6,60));
app.use('/api/ai',limit(25,1));
app.post(['/api/reviews','/api/reports','/api/suggestions'],limit(20,10));
app.post('/api/admin/upload',limit(30,10));
app.post(['/api/admin/upload','/api/suggestions','/api/ai/vision'],express.json({limit:'5mb',inflate:false}));
app.use('/api/auth',express.json({limit:'16kb',inflate:false}));
app.use(express.json({limit:'320kb',inflate:false}));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    data: { service: 'Vivu AI Backend API', timestamp: new Date().toISOString() },
  });
});

// ============================================================================
// ROUTES ĐÃ HOÀN THIỆN (Trưởng nhóm: Cộng đồng, Kiểm duyệt & Thống kê Admin)
// ============================================================================
app.use('/api/reviews', reviewsRouter);
app.use('/api/suggestions', suggestionsRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/admin/stats', statsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/place-images', express.static(uploadDir, { index: false, immutable: true, maxAge: '1y' }));

// ============================================================================
app.use('/api/auth', authRouter);
app.use('/api/places', placesRouter);
app.use('/api/users', usersRouter);
app.use('/api/ai', aiRouter);
app.use('/api/itineraries', itinerariesRouter);
app.use('/api/favorites', favoritesRouter);
// ============================================================================

app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Endpoint không tồn tại.' });
});

app.use(errorHandler);

export default app;
