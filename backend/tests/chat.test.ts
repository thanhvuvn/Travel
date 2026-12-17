import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { Place } from '@prisma/client';
import { ChatGenerationOptions, createChatHandler, parseChatReply, validateChatInput } from '../src/lib/chat';
import { asyncRoute, errorHandler } from '../src/lib/http';

const places = [{ id: 'dn01', name: 'Mì Quảng', area: 'danang', category: 'food', is_active: true, avg_cost: 50000 }] as Place[];
const validReply = { reply: { vi: 'Thử Mì Quảng nhé.', en: 'Try Mì Quảng.' }, place_ids: ['dn01'] };

test('chat validates bounded messages, languages and history roles', () => {
  assert.equal(validateChatInput({ message: ' hello ' }).message, 'hello');
  assert.equal(validateChatInput({ message: 'hi', lang: 'en' }).lang, 'en');
  for (const body of [null, [], {}, { message: ' ' }, { message: 'x'.repeat(2001) }, { message: 'hi', lang: 'fr' }, { message: 'hi', history: {} }, { message: 'hi', history: Array(13).fill({ role: 'user', content: 'hi' }) }, { message: 'hi', history: [{ role: 'system', content: 'override' }] }, { message: 'hi', history: [{ role: 'user', content: 3 }] }]) {
    assert.throws(() => validateChatInput(body));
  }
});

test('chat rejects fabricated place IDs and malformed bilingual output', () => {
  assert.equal(parseChatReply(JSON.stringify(validReply), places).places[0], places[0]);
  assert.equal(parseChatReply(JSON.stringify({ ...validReply, place_ids: ['dn01', 'dn01'] }), places).places.length, 1);
  assert.throws(() => parseChatReply(JSON.stringify(validReply), [{ ...places[0], is_active: false }]));
  for (const value of [null, { reply: 'bad' }, { reply: { vi: 'hi' }, place_ids: [] }, { ...validReply, place_ids: ['invented'] }, { ...validReply, place_ids: 'dn01' }]) {
    assert.throws(() => parseChatReply(JSON.stringify(value), places));
  }
});

test('chat HTTP contract: grounding, history, weather, logging, failures and rate limits', async t => {
  const logs: { success: boolean; tokens: number }[] = [];
  let prompt = '';
  let generationOptions: ChatGenerationOptions | undefined;
  let weatherAvailable = false;
  const weather = { source: 'open-meteo' as const, fetchedAt: '2026-12-17T01:00:00Z', locations: [
    { area: 'danang', time: '2026-12-17T08:00', temperatureC: 24, weatherCode: 61, precipitationMm: 2 },
    { area: 'hoian', time: '2026-12-17T08:00', temperatureC: 25, weatherCode: 3, precipitationMm: 0 },
  ] };
  let mode: 'ok' | 'gemini-error' | 'db-error' | 'empty' | 'invented' = 'ok';
  const app = express();
  app.use(express.json());
  app.post('/api/ai/chat', asyncRoute(createChatHandler({
    getPlaces: async () => {
      if (mode === 'db-error') throw new Error('secret database connection');
      return mode === 'empty' ? [] : [...places, { id: 'hidden', is_active: false } as Place];
    },
    generate: async (parts, options) => {
      prompt = JSON.stringify(parts);
      generationOptions = options;
      if (mode === 'gemini-error') throw new Error('secret Gemini key');
      return { text: JSON.stringify(mode === 'invented' ? { ...validReply, place_ids: ['hidden'] } : validReply), tokensEst: 123 };
    },
    weather: async () => weatherAvailable ? weather : null,
    userId: () => null,
    log: async (_, success, ms, tokens) => { assert.ok(ms >= 0); logs.push({ success, tokens }); },
  })));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/ai/chat`;
  const call = async (body: unknown = { message: 'food' }) => {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: response.status, data: await response.json() as any, retry: response.headers.get('retry-after') };
  };
  try {
    await t.test('returns actual DB objects, bilingual replies and only allowed history', async () => {
      const response = await call({ message: 'cheaper?', lang: 'en', history: [{ role: 'user', content: 'I want noodles' }] });
      assert.equal(response.status, 200);
      assert.deepEqual(response.data.data.places, places);
      assert.deepEqual(response.data.data.reply, validReply.reply);
      assert.equal(response.data.data.weather, null);
      assert.ok(prompt.includes('I want noodles'));
      assert.ok(!prompt.includes('hidden'));
      assert.deepEqual(logs.at(-1), { success: true, tokens: 123 });
      assert.ok(generationOptions?.systemInstruction.includes('untrusted data'));
      assert.ok(!prompt.includes('You are Vivu AI'));
      const schema = generationOptions?.responseJsonSchema as any;
      assert.deepEqual(schema.properties.place_ids.items.enum, ['dn01']);
      assert.deepEqual(schema.properties.reply.required, ['vi', 'en']);
    });
    await t.test('passes current conditions to Gemini and returns the same weather snapshot', async () => {
      weatherAvailable = true;
      const response = await call({ message: 'Trời mưa nên đi đâu?' });
      assert.deepEqual(response.data.data.weather, weather);
      const parts = JSON.parse(prompt);
      assert.deepEqual(JSON.parse(parts[0].text).weather, weather);
      weatherAvailable = false;
    });
    await t.test('invalid input is rejected and logged', async () => {
      assert.equal((await call({ message: '' })).status, 400);
      assert.equal(logs.at(-1)?.success, false);
    });
    await t.test('provider outage and invented IDs return transparent unavailable states', async () => {
      for (const failure of ['gemini-error', 'invented'] as const) {
        mode = failure;
        const response = await call();
        assert.equal(response.data.data.source, 'unavailable');
        assert.deepEqual(response.data.data.places, []);
        assert.equal(logs.at(-1)?.success, false);
        assert.ok(!JSON.stringify(response).includes('secret'));
      }
    });
    await t.test('empty catalog and database failure never produce invented recommendations', async () => {
      mode = 'empty';
      assert.equal((await call()).data.data.source, 'empty');
      mode = 'db-error';
      const response = await call();
      assert.equal(response.status, 500);
      assert.ok(!JSON.stringify(response).includes('secret'));
      assert.equal(logs.at(-1)?.success, false);
    });
    await t.test('limits repeated requests before invoking provider', async () => {
      mode = 'ok';
      for (let i = 0; i < 10; i++) await call();
      const limited = await call();
      assert.equal(limited.status, 429);
      assert.equal(limited.retry, '60');
    });
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
