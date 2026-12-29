import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_PLACES } from '../src/data/seedPlaces';
import { EXTRA_PLACES } from '../src/data/extraPlaces';
import { validatePlace } from '../src/routes/places.routes';

test('catalog contains distinct places and images with valid API metadata', () => {
  assert.equal(new Set(SEED_PLACES.map(p => p.id)).size, SEED_PLACES.length);
  assert.equal(new Set(SEED_PLACES.map(p => p.name.toLowerCase())).size, SEED_PLACES.length);
  assert.equal(new Set(SEED_PLACES.map(p => p.image)).size, SEED_PLACES.length);
  for (const p of SEED_PLACES) {
    assert.equal(validatePlace(p).name, p.name);
    assert.ok(p.lat > 15.75 && p.lat < 16.25 && p.lng > 107.9 && p.lng < 108.45, p.id);
    assert.equal(p.area, p.id.startsWith('dn') ? 'danang' : 'hoian');
  }
});

test('both areas have new places across all filters without fabricated reviews', () => {
  for (const area of ['danang', 'hoian']) {
    const places = EXTRA_PLACES.filter(p => p.area === area);
    assert.deepEqual(new Set(places.map(p => p.category)), new Set(['food', 'beach', 'cafe', 'culture', 'checkin']));
    for (const p of places) {
      assert.ok(SEED_PLACES.includes(p) && p.is_active);
      assert.equal(p.review_count, 0);
      assert.equal(p.rating, 0);
      assert.ok(p.tags.length && p.best_time && p.seasons.length);
      assert.equal(new URL(p.image).protocol, 'https:');
    }
  }
});
