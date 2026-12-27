// 今日の三本。日付だけから、竹3本・客・ステージを決める。同じ日付なら、どの端末でも同じになる。画面には触らない
import { makeBamboo } from './bamboo.js';
import { GUESTS } from './guests.js';
import { STAGES } from './stages.js';

const DAY = 864e5, ZERO = Date.UTC(2026, 11, 26); // 2026-12-27 が1日目
const wrap = (v, n) => ((v % n) + n) % n;
// 端末の暦の日付を、通し番号にする
export const dayOf = (now = new Date()) => Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - ZERO) / DAY);
export const dateOf = (n) => new Date(ZERO + n * DAY); // 世界標準時の0時。表示も世界標準時で行う

// 客とステージ。続く2日で同じものは出ず、30日で一回りする
export const cardOf = (n) => ({ n, guest: wrap((n - 1) * 2, GUESTS.length), stage: wrap((n - 1) * 5, STAGES.length) });

function seeded(seed) { // mulberry32。どの端末でも同じ並びになる整数の計算
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const bambooOf = (n, i) => makeBamboo(GUESTS[cardOf(n).guest].kinds[i], seeded(n * 7919 + i * 104729));

/* ---- 記録。1日に1回だけ。斬るたびに残すので、閉じても続きから始まる ---- */
const KEY = 'takekiri.daily';
let memory = null; // 保存できない端末では、開いている間だけ覚えておく
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || memory; } catch { return memory; } };
export function keep(rec) { memory = rec; try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch {} }
const ok = (rec) => rec && Number.isInteger(rec.n) && Array.isArray(rec.cuts) && rec.cuts.length <= 3 && rec.cuts.every((c) => c?.p?.y > 0);
export function recordOf(n, was = load()) {
  if (ok(was) && was.n === n) return was;
  return { n, cuts: [], done: false, luck: 0, order: 0, last: ok(was) ? was.last ?? null : null, streak: ok(was) ? was.streak || 0 : 0 };
}
export function finish(rec, order, luck) {
  if (rec.done) return rec;
  return { ...rec, done: true, order, luck, streak: rec.last === rec.n - 1 ? rec.streak + 1 : 1, last: rec.n };
}
