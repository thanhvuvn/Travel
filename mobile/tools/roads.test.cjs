// Run from mobile with node -r ../backend/node_modules/tsx/dist/cjs/index.cjs --test tools/roads.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { roadDistance, roadPath } = require('../src/utils/roadDistance.ts');

const origin = {lat:16.068,lng:108.2215};
const market = {lat:16.0683,lng:108.2244};

test('central Da Nang respects one-way access to Han Market', () => {
  const forward = roadDistance(origin,market);
  const reverse = roadDistance(market,origin);
  assert.ok(forward > 0.5 && forward < 0.65);
  assert.ok(reverse > 0.35 && reverse < forward);
  assert.equal(roadDistance(origin,origin),0);
});

test('crossing the Han River detours via the street network', () => {
  const opposite = {lat:16.068,lng:108.234};
  assert.ok(roadDistance(origin,opposite) > 1.8);
  const path = roadPath(origin,opposite);
  assert.ok(path.length>5);
  assert.ok(path.some(([lat])=> Math.abs(lat-origin.lat)>0.002));
});

test('no fictional distance or line to a location outside the extract', () => {
  const outside = {lat:10.77,lng:106.7};
  assert.equal(roadDistance(origin,outside),null);
  assert.deepEqual(roadPath(outside,market),[]);
});
