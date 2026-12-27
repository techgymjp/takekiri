import test from 'node:test';
import assert from 'node:assert/strict';
import { dayOf, dateOf, cardOf, bambooOf, recordOf, finish } from '../js/daily.js';
import { createPace, guess, PACE } from '../js/pace.js';

test('同じ日は同じ竹、違う日は違う竹', () => {
  assert.equal(dayOf(new Date(2026, 11, 27, 0, 0)), 1);
  assert.equal(dayOf(new Date(2026, 11, 27, 23, 59)), 1);
  assert.equal(dayOf(new Date(2027, 0, 1, 5)), 6);
  for (let d = 0; d < 500; d++) { const at = new Date(2027, 0, 1 + d, 12); assert.equal(dayOf(at), 6 + d); assert.equal(dateOf(6 + d).getUTCDate(), at.getDate()); } // 夏時間でもずれない
  assert.deepEqual(bambooOf(12, 1), bambooOf(12, 1));
  const seen = new Set(); for (let n = -3; n < 400; n++) for (let i = 0; i < 3; i++) seen.add(bambooOf(n, i).nodes[0].y);
  assert.equal(seen.size, 403 * 3);
  // 配り直しで竹が変わると、人によって違う竹になる。値を固定しておく
  assert.equal(bambooOf(1, 0).nodes[0].y.toFixed(9), '-2.057820903');
});
test('客とステージは、続く2日で同じにならない', () => {
  const pairs = new Set();
  for (let n = -5; n < 60; n++) { const a = cardOf(n), b = cardOf(n + 1); assert.ok(a.guest !== b.guest && a.stage !== b.stage && a.guest >= 0 && a.stage >= 0); pairs.add(`${a.guest}${a.stage}`); }
  assert.equal(pairs.size, 30);
});
test('記録は1日1回。続けた日数を数える', () => {
  const cut = { p: { x: 0, y: 1, z: 0, d: 0 }, face: 'calm' };
  let r = recordOf(5, null); assert.deepEqual([r.cuts.length, r.done], [0, false]);
  r = { ...r, cuts: [cut] }; assert.equal(recordOf(5, r).cuts.length, 1); // 途中から
  r = finish({ ...r, cuts: [cut, cut, cut] }, 1, 90); assert.equal(r.streak, 1);
  assert.equal(finish(r, 0, 10).luck, 90); // 2回目は変わらない
  let six = recordOf(6, r); assert.deepEqual([six.cuts.length, six.done], [0, false]);
  six = finish(six, 1, 80); assert.equal(six.streak, 2);
  assert.equal(finish(recordOf(8, six), 1, 70).streak, 1); // 1日あくと1から
  assert.equal(finish(recordOf(8, { ...recordOf(7, six), cuts: [cut] }), 1, 70).streak, 1); // 途中でやめた日は数えない
  for (const bad of [{}, { n: 5 }, { n: 5, cuts: [{}] }, 7]) assert.equal(recordOf(5, bad).cuts.length, 0);
});
const mem = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };
const feed = (p, sec, n = 1) => { for (let i = 0; i < PACE.size * n; i++) p.note(typeof sec === 'function' ? sec(i, p.level) : sec); return p.level; };
test('遅い端末だけ軽くする', () => {
  const nav = {}, at = (o = {}) => createPace({ store: mem(), nav, now: 1e12, ...o });
  assert.equal(feed(at(), 1 / 60, 9), 0);
  assert.equal(feed(at(), (i) => (i % 9 === 0 ? 0.2 : 1 / 60), 9), 0);      // ときどきの引っかかり
  assert.equal(feed(at(), (i, l) => [0.05, 0.04, 0.03, 0.02, 0.015][l], 9), 3); // 足りるところで止まる
  assert.equal(feed(at(), (i, l) => 0.2 - l * 0.03, 9), PACE.top);
  assert.equal(feed(at(), 1 / 30, 9), 0);                                    // 毎秒30コマに抑えられた端末
  const store = mem(); feed(createPace({ store, nav, now: 1e12 }), (i, l) => 0.2 - l * 0.03, 9);
  assert.equal(createPace({ store, nav, now: 1e12 + 864e5 }).level, PACE.top); // 次に開いたときも覚えている
  assert.equal(createPace({ store, nav, now: 1e12 + 9 * 864e5 }).level, 0);
  assert.equal(guess({ deviceMemory: 2, hardwareConcurrency: 8 }), 2); assert.equal(guess({}), 0);
});
