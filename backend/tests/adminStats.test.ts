import test from 'node:test';
import assert from 'node:assert/strict';
import { callHistory } from '../src/lib/adminStats';

test('Admin compares actual seven-day windows at Vietnam midnight, including empty days', () => {
  const history = callHistory(new Date('2026-01-01T17:05:00Z'));
  const { dailyCalls, weeklyCalls, previousWeek } = history.summarize([
    '2025-12-26T16:59:59Z', '2025-12-26T17:00:00Z', '2026-01-01T17:00:00Z',
  ].map(date => ({ created_at: new Date(date) })));
  assert.equal(dailyCalls.length, 30);
  assert.equal(previousWeek.length, 7);
  assert.equal(weeklyCalls.length, 7);
  assert.equal(previousWeek[6].v, 1);
  assert.equal(weeklyCalls[0].v, 1);
  assert.equal(weeklyCalls[1].v, 0);
  assert.deepEqual(weeklyCalls[6], { date: '2026-01-02', d: 'T6', v: 1, successes: 0, tokens: 0, ms: 0 });
});
