// 竹・節・斬る面の計算。画面には触らない。y が上、竹の軸は x = z = 0、外側の半径は 1。
import { BAMBOO, KINDS, CUT, FACE, LUCK } from './config.js';

export const INNER = 1 - BAMBOO.wall;
export const RIDGE = [0.05, 0.085, 0.028, 0.032, 0.02]; // 節のふくらみ：上の輪の高さと幅、皮の跡の高さと幅、すぐ上のくびれ
const between = ([a, b], k) => a + (b - a) * k;

export function makeBamboo(kind = 'straight', random = Math.random) {
  const nodes = [], k = KINDS[kind];
  for (let y = between(BAMBOO.firstNode, random()); y < BAMBOO.top - 1; y += between(k.gap, random())) {
    const way = random() * Math.PI * 2, tilt = between(BAMBOO.nodeTilt, random());
    nodes.push({ y, tx: Math.cos(way) * tilt, tz: Math.sin(way) * tilt });
  }
  const lean = k.lean ? between(k.lean, random()) * (random() < 0.5 ? -1 : 1) : 0;
  return { nodes, kind, lean, size: k.size || 1, sway: k.sway || 0 };
}

// 節の板の高さ。ふちは外から見える節の輪と同じ高さで、中央が少し低い皿の形
export const nodeHeight = (n, x, z) =>
  n.y + n.tx * x + n.tz * z - BAMBOO.nodeCup * Math.max(0, 1 - (x * x + z * z) / (INNER * INNER));

// 外側の半径。節の所だけふくらむ
export function outerRadius(nodes, y, x, z) {
  let r = 1;
  for (const n of nodes) {
    const h = y - (n.y + n.tx * x + n.tz * z);
    r += RIDGE[0] * Math.exp(-((h / RIDGE[1]) ** 2)) + RIDGE[2] * Math.exp(-(((h + 0.18) / RIDGE[3]) ** 2)) - RIDGE[4] * Math.exp(-(((h - 0.25) / 0.16) ** 2));
  }
  return r;
}

// 目の位置と、なぞり始め・終わり（竹の軸を通る正面の面の上の点）を通る面で斬る。
// 目も通るので、画面ではなぞった線のとおりに切れ、斬った瞬間の切り口は真横からになって見えない。
export function cutPlane(eye, a, b) {
  const u = [a.x - eye.x, a.y - eye.y, a.z - eye.z], v = [b.x - eye.x, b.y - eye.y, b.z - eye.z];
  let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const len = Math.hypot(...n) * (n[1] < 0 ? -1 : 1);
  n = n.map((c) => c / len);
  return { x: n[0], y: n[1], z: n[2], d: n[0] * a.x + n[1] * a.y + n[2] * a.z };
}
export const planeHeight = (p, x, z) => (p.d - p.x * x - p.z * z) / p.y;
export const slope = (p) => Math.hypot(p.x, p.z) / p.y;

// 竹を横切ったか。だめなら空振り
export function crosses(a, b) {
  const lo = Math.max(-1, Math.min(a.x, b.x)), hi = Math.min(1, Math.max(a.x, b.x));
  if (hi - lo < 2 * CUT.minAcross) return false;
  const k = (b.y - a.y) / (b.x - a.x), y = a.y - k * a.x;
  return Math.abs(k) <= CUT.maxSlope && y - Math.abs(k) > BAMBOO.bottom + 0.25 && y + Math.abs(k) < BAMBOO.top - 0.5;
}

// 斬った面が節の板を通る所。at は切り口の中心を 0、下の端を -1、上の端を 1 とした位置
export function mouths(bamboo, p) {
  const h = Math.hypot(p.x, p.z) || 1e-9, dx = -p.x / h, dz = -p.z / h; // 切り口が高くなる向き
  const found = [];
  for (const n of bamboo.nodes) {
    let was = null;
    for (let i = 0; i <= 80; i++) {
      const at = i / 40 - 1, x = dx * at * INNER, z = dz * at * INNER;
      const over = planeHeight(p, x, z) - nodeHeight(n, x, z);
      if (was !== null && was < 0 && over >= 0) { found.push({ at, node: n }); break; }
      was = over;
    }
  }
  return found;
}
export function faceOf(bamboo, p) {
  const m = mouths(bamboo, p);
  if (Math.atan(slope(p)) * 180 / Math.PI < FACE.flat) return 'calm';
  if (!m.length) return 'blank';
  if (m.length > 1) return 'double';
  return Math.abs(m[0].at) < FACE.center ? 'smile' : 'smirk';
}

/* ---- 福 ---- */
const clamp = (v) => Math.min(1, Math.max(0, v));
// 1本の笑顔の良さ（0〜1）。節が真ん中あたりなら満点で、端ほど下がる。二重の口は大当たり
export function smileOf(bamboo, p) {
  const m = mouths(bamboo, p), deg = Math.atan(slope(p)) * 180 / Math.PI;
  if (m.length > 1) return 1;
  const tilt = clamp((deg - 12) / 13), mouth = m.length ? 1 - 0.6 * clamp((Math.abs(m[0].at) - 0.5) / 0.45) : 0.12;
  return 0.12 + (mouth - 0.12) * tilt;
}
// 3本の高さのつり合い（0〜1）。高い順に並べ、段差がはっきりあればよい
export function balanceOf(heights) {
  const h = heights.slice().sort((a, b) => b - a), [lo, hi] = LUCK.step;
  const step = (d) => (d < lo ? d / lo : clamp((LUCK.none - d) / (LUCK.none - hi)));
  return (step(h[0] - h[1]) + step(h[1] - h[2])) / 2;
}
export const luckOf = (order, cuts) => Math.round(LUCK.order * order + LUCK.height * balanceOf(cuts.map((c) => c.height)));
