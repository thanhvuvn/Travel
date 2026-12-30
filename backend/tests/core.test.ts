import { Secret, TOTP } from 'otpauth';
import { security } from '../src/lib/security';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import app from '../src/app';
import { prisma } from '../src/lib/prisma';
import { signToken } from '../src/lib/auth';
import { SEED_PLACES } from '../src/data/seedPlaces';

// HTTP contract tests with a deliberately isolated in-memory Prisma double.
// They never read .env or connect to a database. Real PostgreSQL integration is separate.
test('core HTTP contracts, authentication and authorization', async t => {
  process.env.JWT_SECRET = randomBytes(48).toString('hex');
  const users: any[] = [
    { id: 'admin', email: 'admin@test.vn', name: 'Admin', role: 'admin', is_locked: false, password_hash: await bcrypt.hash('password', 4) },
    { id: 'user', email: 'user@test.vn', name: 'User', role: 'user', is_locked: false, password_hash: await bcrypt.hash('password', 4) },
  ];
  const places: any[] = [{ id: 'p1', name: 'Beach', is_active: true }, { id: 'p2', name: 'Hidden', is_active: false }];
  const select = (u: any, selection: any) => !u ? null : selection ? Object.fromEntries(Object.keys(selection).map(k => [k, u[k]])) : { ...u };
  const patch = (object: any, method: string, implementation: any) => {
    const original = object[method];
    object[method] = implementation;
    t.after(() => { object[method] = original; });
  };
  const revoked = new Set<string>();
  patch(security,'revoked',async(id:string)=>revoked.has(id));
  patch(security,'revoke',async(id:string)=>revoked.add(id));
  const logged: unknown[][] = [];
  patch(prisma, '$transaction', async (change: any) => typeof change === 'function' ? change(prisma) : Promise.all(change));
  patch(prisma, '$executeRaw', async (_sql: unknown, ...values: unknown[]) => logged.push(values));
  patch(prisma.user, 'findUnique', async ({ where, select: selection }: any) => select(users.find(u => where.id ? u.id === where.id : u.email === where.email), selection));
  patch(prisma.user, 'findMany', async ({ select: selection, skip = 0, take = users.length }: any) => users.slice(skip, skip + take).map(u => select(u, selection)));
  patch(prisma.user, 'create', async ({ data, select: selection }: any) => {
    const u = { id: 'new', role: 'user', is_locked: false, ...data }; users.push(u); return select(u, selection);
  });
  patch(prisma.user, 'update', async ({ where, data, select: selection }: any) => {
    const u = users.find(u => u.id === where.id); Object.assign(u, data); return select(u, selection);
  });
  patch(prisma.place, 'findMany', async ({ where = {} }: any) => places.filter(p => where.is_active === undefined || p.is_active === where.is_active));
  patch(prisma.place, 'findFirst', async ({ where }: any) => places.find(p => p.id === where.id && (where.is_active === undefined || p.is_active === where.is_active)) || null);
  patch(prisma.place, 'create', async ({ data }: any) => { const p = { id: 'created', ...data }; places.push(p); return p; });
  patch(prisma.place, 'update', async ({ where, data }: any) => { const p = places.find(p => p.id === where.id); Object.assign(p, data); return p; });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address() as { port: number };
  const call = async (path: string, method = 'GET', body?: unknown, token?: string) => {
    const response = await fetch(`http://127.0.0.1:${address.port}/api${path}`, {
      method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: await response.json() as any };
  };
  const admin = signToken('admin');
  const user = signToken('user');
  try {
    await t.test('live changes isolate moderation and wake waiting clients', async () => {
      const original = prisma.$queryRaw;
      let publicVersion = 'one';
      patch(prisma, '$queryRaw', async (_template: TemplateStringsArray, query: {sql:string}) =>
        [{version:query.sql.includes('suggestions') ? 'private' : publicVersion}]);
      try {
        assert.equal((await call('/admin/changes')).status,401);
        assert.equal((await call('/admin/changes','GET',undefined,user)).status,403);
        assert.equal((await call('/admin/changes','GET',undefined,admin)).body.data.version,'private');
        assert.equal((await call('/changes')).body.data.version,'one');
        const waiting = call('/changes?since=one');
        publicVersion = 'two';
        assert.equal((await waiting).body.data.version,'two');
      } finally { prisma.$queryRaw = original; }
    });
    await t.test('logout invalidates exactly one session and contributions require authentication',async()=>{
      const token=signToken('user');
      assert.equal((await call('/auth/logout','POST',{},token)).status,200);
      assert.equal((await call('/auth/me','GET',undefined,token)).status,401);
      assert.equal((await call('/auth/me','GET',undefined,user)).status,200);
      for(const path of ['/reviews','/suggestions','/reports']) assert.equal((await call(path,'POST',{})).status,401);
      assert.equal((await call('/auth/login','POST',{password:'x'.repeat(20000)})).status,413);
    });
    await t.test('web login issues an HttpOnly cookie and validates write requests', async () => {
      const base = 'http://127.0.0.1:' + address.port + '/api/auth';
      const headers = {'Content-Type':'application/json', 'X-Vivu-Client':'web'};
      const login = await fetch(base+'/login',{method:'POST',headers,body:JSON.stringify({email:users[1].email,password:'password'})});
      const cookie = login.headers.get('set-cookie') || '';
      assert.match(cookie,/HttpOnly/);
      assert.match(cookie,/SameSite=Lax/);
      assert.equal((await login.json() as any).data.token,undefined);
      const Cookie = cookie.split(';')[0];
      const logout = (extra:Record<string,string>) => fetch(base+'/logout',{method:'POST',headers:{Cookie,...extra}});
      assert.equal((await logout({})).status,403);
      assert.equal((await logout(headers)).status,200);
      assert.equal((await fetch(base+'/me',{headers:{Cookie}})).status,401);
      assert.equal((await call('/auth/google','POST',{accessToken:'unsupported'})).status,400);
    });
    await t.test('admin OTP rejects old sessions, missing codes and replays',async () => {
      const previous=process.env.ADMIN_TOTP_SECRETS;
      const secret=new Secret({size:20});
      process.env.ADMIN_TOTP_SECRETS=JSON.stringify({admin:secret.base32});
      const seen=new Set<string>();
      const reserve=security.reserve;
      security.reserve=async key=>{if(seen.has(key))return false; seen.add(key);return true;};
      try {
        const login=(otp?:string)=>call('/auth/login','POST',{email:users[0].email,password:'password',otp});
        assert.equal((await call('/auth/me','GET',undefined,admin)).status,401);
        assert.equal((await login()).status,401);
        const code=new TOTP({secret}).generate();
        const result=await login(code);
        assert.equal(result.status,200);
        assert.equal((await call('/auth/me','GET',undefined,result.body.data.token)).status,200);
        assert.equal((await login(code)).status,401);
      } finally {
        security.reserve=reserve;
        if(previous===undefined) delete process.env.ADMIN_TOTP_SECRETS;
        else process.env.ADMIN_TOTP_SECRETS=previous;
      }
    });
    await t.test('AI quota blocks excess calls before contacting providers',async () => {
      const reserve=security.reserve;
      const limits:number[]=[];
      security.reserve=async (_key,limit)=>{limits.push(limit);return false;};
      try {
        assert.equal((await call('/ai/plan','POST',{})).status,429);
        assert.equal((await call('/ai/chat','POST',{})).status,429);
        assert.equal((await call('/ai/vision','POST',{},user)).status,429);
        assert.deepEqual(limits,[2,15,100]);
      } finally {security.reserve=reserve;}
    });
    await t.test('admin stats require an administrator', async () => {
      assert.equal((await call('/admin/stats')).status, 401);
      assert.equal((await call('/admin/stats', 'GET', undefined, user)).status, 403);
    });
    await t.test('admin dashboard returns actual usage totals and all three ranges', async () => {
      for (const model of [prisma.place, prisma.user, prisma.review, prisma.placeSuggestion, prisma.placeReport]) {
        patch(model, 'count', async () => 1);
      }
      patch(prisma.aiLog, 'count', async () => 2);
      patch(prisma.aiLog, 'aggregate', async () => ({ _avg: { response_ms: 1200 }, _sum: { tokens_est: 4567 } }));
      patch(prisma.aiLog, 'findMany', async () => [{ created_at: new Date() }]);
      const result = await call('/admin/stats', 'GET', undefined, admin);
      assert.equal(result.status, 200);
      const data = result.body.data;
      assert.equal(data.aiStats.prompt_tokens_est, 4567);
      assert.equal(data.dailyCalls.length, 30);
      assert.equal(data.previousWeek.length, 7);
      assert.equal(data.weeklyCalls[6].v, 1);
      assert.equal(data.moderation.total, 3);
    });
    await t.test('admin list pagination is protected and bounded', async () => {
      assert.equal((await call('/admin/list/places')).status, 401);
      assert.equal((await call('/admin/list/users', 'GET', undefined, user)).status, 403);
      assert.equal((await call('/admin/list/users?page=-1', 'GET', undefined, admin)).status, 400);
      assert.equal((await call('/admin/list/places?sort=invalid', 'GET', undefined, admin)).status, 400);
      const originalLength = users.length;
      for (let i = 0; i < 13; i++) users.push({ ...users[0], id: 'extra-' + i });
      patch(prisma.user, 'count', async () => users.length);
      const result = await call('/admin/list/users', 'GET', undefined, admin);
      const second = await call('/admin/list/users?page=2', 'GET', undefined, admin);
      assert.equal(result.body.data.rows.length, 10);
      assert.equal(second.body.data.total, users.length);
      assert.deepEqual(second.body.data.rows.map((u: any) => u.id), users.slice(10).map(u => u.id));
      users.length = originalLength;
      assert.equal(result.status, 200);
      assert.ok(result.body.data.rows.every((u: any) => !('password_hash' in u)));
      assert.equal((await call('/suggestions/test/reject', 'PATCH', { reason: '  ' }, admin)).status, 400);
    });
    await t.test('only approved reviews are public and queues are admin only', async () => {
      for (const path of ['/reports', '/suggestions']) {
        assert.equal((await call(path)).status, 401);
        assert.equal((await call(path, 'GET', undefined, user)).status, 403);
      }
      patch(prisma.review, 'findMany', async ({where}: any) => {
        assert.deepEqual(where, { status: 'approved' });
        return [];
      });
      assert.equal((await call('/reviews?status=pending')).status, 200);
      assert.equal((await call('/itineraries/mine/activity')).status, 401);
    });
    await t.test('trip date and interests survive creation; invalid dates are rejected', async () => {
      patch(prisma.itinerary, 'create', async ({data}: any) => ({ ...data, id: 'trip-test' }));
      const body = { title: 'Trip', start_date: '2026-02-29', interests: ['food'] };
      assert.equal((await call('/itineraries','POST',body,user)).status,400);
      body.start_date = '2026-12-24';
      const result = await call('/itineraries','POST',body,user);
      assert.equal(result.status,201);
      assert.deepEqual(result.body.data.interests,body.interests);
      assert.equal(result.body.data.start_date,body.start_date);
      assert.equal(result.body.data.user_id,'user');
      assert.equal((await call('/itineraries/id/share','POST',{ enabled:true })).status,401);
      assert.equal((await call('/itineraries/id/share','POST',{ enabled:'true' },user)).status,400);
    });
    await t.test('share links render a limited view and can be revoked', async subtest => {
      const execute = prisma.$executeRaw;
      subtest.after(() => { prisma.$executeRaw = execute; });
      let key: string | null = null;
      patch(prisma, '$executeRaw', async (_query: unknown, value: string | null, id: string, owner: string) => {
        if (owner !== 'user' || id !== 'trip') return 0;
        key = value;
        return 1;
      });
      patch(prisma, '$queryRaw', async (_query: unknown, value: string) =>
        key && value === key ? [{ trip_id: 'trip', start_date: '2026-12-24' }] : []);
      patch(prisma.itinerary, 'findUnique', async () => ({title:'Trip <test>', user_id:'private-id',
        items: [{day_number:1,time:'10:00', note:'private-note',place:{name:'Beach',lat:16,lng:108}}]}));
      const path = '/itineraries/trip/share';
      assert.equal((await call(path,'POST',{enabled:true},admin)).status,404);
      const link = (await call(path,'POST',{enabled:true},user)).body.data.share_key;
      assert.ok(link);
      const url = 'http://127.0.0.1:' + address.port + '/api/itineraries/shared/' + link;
      const response = await fetch(url);
      const html = await response.text();
      assert.equal(response.status,200);
      assert.match(html,/Trip &lt;test&gt;/);
      assert.match(html,/Beach/);
      assert.doesNotMatch(html,/private-id|private-note/);
      assert.equal((await call(path,'POST',{enabled:false},user)).status,200);
      assert.equal((await fetch(url)).status,404);
    });
    await t.test('moderation actions require an administrator', async () => {
      for (const path of ['/reviews/r/status', '/reviews/r', '/suggestions/s/approve', '/suggestions/s/reject', '/reports/r/resolve']) {
        const method = path === '/reviews/r' ? 'DELETE' : 'PATCH';
        assert.equal((await call(path, method)).status, 401);
        assert.equal((await call(path, method, {}, user)).status, 403);
      }
    });
    await t.test('public list/detail hide inactive places; admin list requires current admin role', async () => {
      assert.equal((await call('/places')).body.data.length, 1);
      assert.equal((await call('/places/p2')).status, 404);
      assert.equal((await call('/places?include_inactive=true')).status, 401);
      assert.equal((await call('/places?include_inactive=true', 'GET', undefined, user)).status, 403);
      assert.equal((await call('/places?include_inactive=true', 'GET', undefined, admin)).body.data.length, 2);
      assert.equal((await call('/places?area=invalid')).status, 400);
    });
    await t.test('register validates, normalizes email, hashes password and ignores injected role', async () => {
      assert.equal((await call('/auth/register', 'POST', { email: 'bad', password: 'password' })).status, 400);
      const result = await call('/auth/register', 'POST', { name: 'New User', email: ' NEW@Test.vn ', password: 'password', role: 'admin' });
      assert.equal(result.status, 201);
      assert.equal(result.body.data.user.email, 'new@test.vn');
      assert.equal(result.body.data.user.role, 'user');
      assert.equal(result.body.data.user.password_hash, undefined);
      assert.ok(await bcrypt.compare('password', users.find(u => u.id === 'new').password_hash));
      assert.equal((await call('/auth/register', 'POST', { name: 'New User', email: 'new@test.vn', password: 'password' })).status, 409);
    });
    await t.test('login/me reject bad, expired and forged tokens; never expose password hash', async () => {
      assert.equal((await call('/auth/login', 'POST', { email: 'user@test.vn', password: 'wrongpass' })).status, 401);
      const login = await call('/auth/login', 'POST', { email: 'USER@test.vn', password: 'password' });
      assert.equal(login.status, 200);
      const me = await call('/auth/me', 'GET', undefined, login.body.data.token);
      assert.equal(me.body.data.id, 'user'); assert.equal(me.body.data.password_hash, undefined);
      assert.equal((await call('/auth/me')).status, 401);
      assert.equal((await call('/auth/me', 'GET', undefined, user + 'x')).status, 401);
      const expired = jwt.sign({}, process.env.JWT_SECRET!, { subject: 'user', expiresIn: -1, issuer: 'vivu-api', audience: 'vivu-client' });
      assert.equal((await call('/auth/me', 'GET', undefined, expired)).status, 401);
    });
    await t.test('admin CRUD validates coordinates, protects routes, and DELETE only hides', async () => {
      const data = { area: 'danang', category: 'beach', name: 'Test', type: 'Beach', description: 'Description', image: '', lat: 16, lng: 108 };
      assert.equal((await call('/places', 'POST', data)).status, 401);
      assert.equal((await call('/places', 'POST', data, user)).status, 403);
      assert.equal((await call('/places', 'POST', { ...data, lat: 91 }, admin)).status, 400);
      assert.equal((await call('/places', 'POST', data, admin)).status, 201);
      const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
      assert.equal((await call('/places/created', 'PUT', { image }, admin)).status, 200);
      assert.equal((await call('/places/created', 'PUT', { image: 'data:image/svg+xml;base64,AAAA' }, admin)).status, 400);
      assert.equal((await call('/places/created', 'PUT', { image: image + 'A'.repeat(204800) }, admin)).status, 400);
      assert.equal((await call('/places/created', 'PUT', { name: 'Renamed' }, admin)).body.data.name, 'Renamed');
      assert.equal((await call('/places/p1', 'DELETE', undefined, admin)).body.data.is_active, false);
      assert.ok(logged.some(row => row[0] === 'admin' && row[2] === 'Ẩn địa điểm' && row[3] === 'p1'));
      assert.equal(places.length, 3); // physical row preserved, no cascading delete
      assert.equal((await call('/places/p1/toggle', 'PATCH', { is_active: true }, admin)).body.data.is_active, true);
    });
    await t.test('lock immediately blocks login and existing JWT; admin accounts cannot be locked', async () => {
      assert.equal((await call('/users', 'GET', undefined, user)).status, 403);
      const list = await call('/users', 'GET', undefined, admin);
      assert.equal(list.status, 200); assert.ok(list.body.data.every((u: any) => !('password_hash' in u)));
      assert.equal((await call('/users/user/lock', 'PATCH', { is_locked: 'yes' }, admin)).status, 400);
      assert.equal((await call('/users/admin/lock', 'PATCH', { is_locked: true }, admin)).status, 403);
      assert.equal((await call('/users/user/lock', 'PATCH', { is_locked: true }, admin)).status, 200);
      assert.equal((await call('/auth/me', 'GET', undefined, user)).status, 403);
      assert.equal((await call('/auth/login', 'POST', { email: 'user@test.vn', password: 'password' })).status, 403);
      await call('/users/user/lock', 'PATCH', { is_locked: false }, admin);
      assert.equal((await call('/auth/me', 'GET', undefined, user)).status, 200);
    });
    await t.test(`reset seed requires admin and local DB, restores ${SEED_PLACES.length} rows without removing custom data`, async () => {
      const previous = { DATABASE_URL: process.env.DATABASE_URL, DIRECT_URL: process.env.DIRECT_URL, NODE_ENV: process.env.NODE_ENV };
      let upserts = 0;
      patch(prisma.place, 'upsert', async ({ where, update, create }: any) => {
        upserts++;
        const existing = places.find(p => p.id === where.id);
        if (existing) { Object.assign(existing, update); return existing; }
        const place = { ...create }; places.push(place); return place;
      });
      try {
        process.env.NODE_ENV = 'test';
        process.env.DATABASE_URL = 'postgresql://localhost/vivu_test';
        process.env.DIRECT_URL = 'postgresql://localhost/vivu_test';
        assert.equal((await call('/places/reset-seed', 'POST')).status, 401);
        assert.equal((await call('/places/reset-seed', 'POST', undefined, user)).status, 403);
        process.env.DATABASE_URL = 'postgresql://remote.invalid/vivu';
        assert.equal((await call('/places/reset-seed', 'POST', undefined, admin)).status, 403);
        process.env.DATABASE_URL = 'postgresql://localhost/vivu_test';
        process.env.DIRECT_URL = 'postgresql://remote.invalid/vivu';
        assert.equal((await call('/places/reset-seed', 'POST', undefined, admin)).status, 403);
        process.env.DIRECT_URL = 'postgresql://localhost/vivu_test';
        process.env.NODE_ENV = 'production';
        assert.equal((await call('/places/reset-seed', 'POST', undefined, admin)).status, 403);
        assert.equal(upserts, 0);
        process.env.NODE_ENV = 'test';
        places.push({ id: 'dn01', name: 'Changed demo', is_active: false, rating: 3.2, review_count: 8 });
        const customBefore = JSON.stringify(places.find(p => p.id === 'created'));
        const usersBefore = JSON.stringify(users);
        const reset = await call('/places/reset-seed', 'POST', undefined, admin);
        assert.equal(reset.status, 200);
        assert.equal(reset.body.data.restored_count, SEED_PLACES.length);
        assert.equal(places.find(p => p.id === 'dn01').is_active, true);
        assert.notEqual(places.find(p => p.id === 'dn01').name, 'Changed demo');
        assert.equal(places.find(p => p.id === 'dn01').rating, 3.2);
        assert.equal(places.find(p => p.id === 'dn01').review_count, 8);
        assert.equal(JSON.stringify(places.find(p => p.id === 'created')), customBefore);
        assert.equal(JSON.stringify(users), usersBefore);
        const count = places.length;
        assert.equal((await call('/places/reset-seed', 'POST', undefined, admin)).status, 200);
        assert.equal(places.length, count);
      } finally {
        for (const [key, value] of Object.entries(previous)) {
          if (value === undefined) delete process.env[key]; else process.env[key] = value;
        }
      }
    });
    await t.test('CORS allows configured web origin and rejects unlisted origin', async () => {
      const allowed = await fetch(`http://127.0.0.1:${address.port}/api/health`, { headers: { Origin: 'http://localhost:8081' } });
      assert.equal(allowed.status, 200);
      assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:8081');
      const denied = await fetch(`http://127.0.0.1:${address.port}/api/health`, { headers: { Origin: 'https://unlisted.invalid' } });
      assert.equal(denied.status, 403);
      assert.equal((await denied.json()).success, false);
    });
    await t.test('last approved review deletion clears stale ratings', async () => {
      patch(prisma.review,'delete',async()=>({id:'review-test',place_id:'p1',user_name:'Test'}));
      patch(prisma.review,'aggregate',async()=>({_count:{id:0},_avg:{rating:null}}));
      const place = {rating:5,review_count:1};
      patch(prisma.place,'update',async({data}:any)=>Object.assign(place,data));
      assert.equal((await call('/reviews/review-test','DELETE',undefined,admin)).status,200);
      assert.deepEqual(place,{rating:0,review_count:0});
    });
    await t.test('personal collections require authentication and use the session owner', async () => {
      const path='/itineraries/mine/lists';
      assert.equal((await call(path)).status,401);
      assert.equal((await call(path,'PATCH',{name:'invalid',add:[],remove:[]},user)).status,400);
      patch(prisma,'$queryRaw',async (_sql:unknown,uid:string,name:string,add:string[])=>{
        assert.equal(uid,'user');
        assert.equal(name,'visited');
        return [{entries:add}];
      });
      const response=await call(path,'PATCH',{name:'visited',add:['p1'],remove:[],user_id:'admin'},user);
      assert.deepEqual(response.body.data,['p1']);
    });
    await t.test('trip charges are validated and creation returns the saved amount',async()=>{
      const body={title:'Trip',extra_cost:300000};
      assert.equal((await call('/itineraries','POST',{...body,extra_cost:-1},user)).status,400);
      assert.equal((await call('/itineraries','POST',body,user)).body.data.extra_cost,300000);
      assert.equal((await call('/admin/activity?before=bad','GET',undefined,admin)).status,400);
    });
    await t.test('JSON errors, unknown routes and server failures use standard envelopes', async () => {
      const malformed = await fetch(`http://127.0.0.1:${address.port}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
      assert.equal(malformed.status, 400); assert.equal((await malformed.json()).success, false);
      assert.equal((await call('/missing')).status, 404);
      patch(prisma.place, 'findMany', async () => { throw new Error('private database detail'); });
      const failure = await call('/places');
      assert.equal(failure.status, 500); assert.equal(failure.body.success, false);
      assert.ok(!failure.body.message.includes('private'));
    });
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
