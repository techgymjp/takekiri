import { swayAt, SWAY, STAGES } from '../js/stages.js';
import { KINDS } from '../js/config.js';
import { GUESTS, pleased, HAPPY } from '../js/guests.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBamboo, cutPlane, planeHeight, crosses, faceOf, mouths, slope, smileOf, balanceOf, luckOf } from '../js/bamboo.js';

const eye = { x: 0, y: 0.9, z: 19 }, rad = Math.PI / 180;
const nodes = [{ y: -3, tx: 0, tz: 0 }, { y: 1, tx: 0, tz: 0 }, { y: 4.4, tx: 0, tz: 0 }];
const stroke = (deg, y, w = 1.5) => [{ x: -w, y: y - w * Math.tan(deg * rad), z: 0 }, { x: w, y: y + w * Math.tan(deg * rad), z: 0 }];
const face = (deg, y) => faceOf({ nodes }, cutPlane(eye, ...stroke(deg, y)));

test('なぞった線のとおりに切れる。角度を直さない', () => {
  for (const deg of [-70, -33, 0, 12.5, 45, 71]) {
    const p = cutPlane(eye, ...stroke(deg, 1.2));
    for (const x of [-1, 0, 1]) assert.ok(Math.abs(planeHeight(p, x, 0) - (1.2 + x * Math.tan(deg * rad))) < 1e-9);
    assert.ok(Math.abs(planeHeight(p, 0, eye.z) - eye.y) < 1e-9); // 切り口は真横からになり、斬った瞬間は見えない
  }
});
test('なぞる向きと左右を変えても、同じ顔', () => {
  for (const deg of [15, 30, 45, 60, 68]) for (let y = -2; y < 4; y += 0.23) {
    const [a, b] = stroke(deg, y);
    assert.equal(faceOf({ nodes }, cutPlane(eye, a, b)), faceOf({ nodes }, cutPlane(eye, b, a)));
    assert.equal(face(deg, y), face(-deg, y));
  }
});
test('節へのかかり方で顔が変わる', () => {
  assert.equal(face(45, 1), 'smile');
  assert.equal(face(45, 1.4), 'smirk');
  assert.equal(face(45, 2.7), 'blank');
  assert.equal(face(10, 1), 'calm');
  assert.equal(face(66, 2.6), 'double');
});
test('空振りの見分け', () => {
  assert.ok(crosses(...stroke(45, 1)));
  assert.ok(!crosses({ x: -2, y: 1 }, { x: -1.2, y: 1 }));  // 届かない
  assert.ok(!crosses({ x: 0, y: 1 }, { x: 0.05, y: 1 }));   // 短い
  assert.ok(!crosses({ x: -0.6, y: -3 }, { x: 0.6, y: 5 })); // ほとんど縦
  assert.ok(!crosses({ x: -2, y: -4.5 }, { x: 2, y: -4.5 })); // 地面
});
test('ふつうに斬れば、どの顔も出る', () => {
  let s = 5; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const count = {}, kinds = Object.keys(KINDS);
  for (let i = 0; i < 4000; i++) {
    const b = makeBamboo(kinds[i % 5], rnd), p = cutPlane(eye, ...stroke((rnd() * 2 - 1) * 70, -1.5 + rnd() * 4.5)), f = faceOf(b, p);
    assert.ok(Number.isFinite(slope(p)) && mouths(b, p).length < 4);
    count[f] = (count[f] || 0) + 1;
  }
  console.log(count);
  for (const f of ['smile', 'smirk', 'blank', 'calm', 'double']) assert.ok(count[f] > 30, f);
});

test('福は注文7割、高さ3割で、0〜100', () => {
  const q = (deg, y) => smileOf({ nodes }, cutPlane(eye, ...stroke(deg, y)));
  assert.equal(q(45, 1), 1);
  assert.ok(q(45, 1.4) < 1 && q(45, 1.4) > q(45, 2.7));
  assert.ok(q(5, 1) < 0.2);
  assert.equal(balanceOf([1, 3, 2]), 1);
  assert.equal(balanceOf([2, 2, 2]), 0);
  const h = (...v) => v.map((height) => ({ height }));
  assert.equal(luckOf(1, h(1, 3, 2)), 100);
  assert.equal(luckOf(1, h(2, 2, 2)), 70);
  assert.equal(luckOf(0, h(1, 3, 2)), 30);
});
test('台風の揺れは、必ず止まる一瞬がある', () => {
  for (let k = 0; k < 5; k++) for (let t = 0; t < SWAY.still - 0.01; t += 0.05) assert.equal(swayAt((k + 1) * SWAY.cycle - SWAY.still + t + 1e-6), 0);
  let was = 0; for (let t = 0; t < 12; t += 1 / 60) { const v = swayAt(t); assert.ok(Math.abs(v) <= 1 && Math.abs(v - was) < 0.2); was = v; }
  assert.equal(STAGES.length, 6);
});

test('客ごとに正解が違う', () => {
  const b = { nodes }, c = (deg, y) => { const p = cutPlane(eye, ...stroke(deg, y)), m = mouths(b, p); return { face: faceOf(b, p), smile: smileOf(b, p), deg: Math.atan(slope(p)) / rad, at: m.length ? Math.max(...m.map((x) => x.at)) : null }; };
  const smile = c(45, 1), blank = c(45, 2.7), flat = c(2, 2.7), smirk = c(45, 1.4), wide = c(45, 0.3), same = (x) => [x, x, x];
  const ok = (id, cuts) => pleased(id, cuts) >= HAPPY;
  assert.ok(ok('granny', same(smile)) && pleased('granny', same(blank)) > 0.45);
  assert.ok(ok('soba', same(blank)) && !ok('soba', [smile, smile, blank]));
  assert.ok(ok('monk', same(flat)) && !ok('monk', same(smile)));
  assert.ok(ok('kid', same(wide)) && ok('kid', same(smirk)) && !ok('kid', same(smile)));
  assert.ok(ok('oni', same(blank)) && pleased('oni', same(smile)) === 0);
  for (const g of GUESTS) { assert.equal(g.kinds.length, 3); for (const k of g.kinds) assert.ok(KINDS[k]); }
  assert.equal(new Set(GUESTS.flatMap((g) => g.kinds)).size, 5);
});
