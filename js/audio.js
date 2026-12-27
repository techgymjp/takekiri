// 音はすべて計算で作る（素材ファイルなし）。prepare() が終わるまでゲームは始められない。
import { TIME } from './config.js';
import { compose } from './music.js';

const RATE = 22050;
let ctx, master, air, muted = false, stage = 'spring', place;
const buf = {};
try { muted = localStorage.getItem('takekiri.mute') === '1'; } catch {}

const PARTS = 17; // 小分けの数。読み込みの進み具合に使う
let tell = () => {}, parts = 0;
const pause = () => { tell(Math.min(0.99, ++parts / PARTS)); return new Promise((r) => setTimeout(r)); }; // 画面を止めないよう小分けにする
function make(sec, fill, peak = 0) {
  const b = ctx.createBuffer(1, Math.round(sec * RATE), RATE);
  const d = b.getChannelData(0);
  fill(d);
  if (peak) { let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= peak / m; } // 音割れを防ぐ
  return b;
}

export async function prepare(told = () => {}) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  tell = told;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
  air = ctx.createGain(); air.gain.value = 0; air.connect(master);
  let seed = 7;
  const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };
  const TAU = Math.PI * 2;

  // 「スッ」。高い風切り音が一瞬で細くなる
  buf.cut = make(0.34, (d) => {
    let lo = 0, band = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / RATE, f = 0.35 + 0.85 * Math.exp(-t * 9);
      const hi = noise() - lo - 0.55 * band; band += f * hi; lo += f * band;
      const env = Math.min(1, t / 0.012) * Math.exp(-t * 17) * Math.min(1, (0.34 - t) / 0.05);
      d[i] = band * env * 0.55 + Math.sin(TAU * 3150 * t) * Math.exp(-t * 30) * 0.05;
    }
  }, 0.5);
  await pause();

  // 「コーン」。竹の筒が鳴る音と、竹林への響き
  buf.knock = make(1.9, (d) => {
    const tones = [[392, 1, 8], [398, 0.4, 6], [1010, 0.5, 19], [1870, 0.28, 34], [2960, 0.14, 55]];
    for (let i = 0; i < d.length; i++) {
      const t = i / RATE; let v = 0;
      for (const [f, a, k] of tones) v += Math.sin(TAU * f * t) * a * Math.exp(-t * k);
      d[i] = v * 0.42 * Math.min(1, t / 0.0015) + noise() * Math.exp(-t * 260) * 0.35;
    }
    for (const [sec, g] of [[0.083, 0.2], [0.137, 0.17], [0.211, 0.13], [0.317, 0.09]]) {
      const n = Math.round(sec * RATE);
      for (let i = d.length - 1; i >= n; i--) d[i] += d[i - n] * g;
    }
    const tail = RATE * 0.25;
    for (let i = 0; i < tail; i++) d[d.length - 1 - i] *= i / tail;
  }, 0.85);
  await pause();

  // 空振りして刀を納める「チャッ」
  buf.sheath = make(0.16, (d) => {
    for (let i = 0; i < d.length; i++) {
      const t = i / RATE, u = t - 0.055;
      d[i] = noise() * 0.1 * Math.exp(-t * 60) + (u > 0 ? (noise() * 0.16 * Math.exp(-u * 150) + Math.sin(TAU * 1450 * u) * 0.12 * Math.exp(-u * 60)) : 0);
    }
  }, 0.3);
  await pause();

  /* ---- ステージごとの周りの音。どれも継ぎ目なく繰り返す ---- */
  // 端を重ねて、つなぎ目を消した雑音の下地
  const bed = (d, next) => {
    const n = d.length, over = RATE >> 1, raw = new Float32Array(n + over);
    for (let i = 0; i < raw.length; i++) raw[i] = next(i / RATE);
    for (let i = 0; i < n; i++) { const k = i / over; d[i] = k < 1 ? raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k) : raw[i]; }
  };
  const rustle = (vol) => { let a = 0, b = 0; return (t) => { const w = noise(); a += (w - a) * 0.4; b += (a - b) * 0.08; return (a - b) * vol * (0.6 + 0.4 * Math.sin(t * 1.05) * Math.sin(t * 0.63)); }; };
  // 音の高さを点でつないで鳴く。[秒, Hz, 大きさ]
  const sing = (d, at, dots, vol, second = 0.1) => {
    let ph = 0; const end = dots[dots.length - 1][0], n = d.length;
    for (let i = 0, j = 0; i < end * RATE; i++) {
      const t = i / RATE; while (t > dots[j + 1][0]) j++;
      const [t0, f0, v0] = dots[j], [t1, f1, v1] = dots[j + 1], k = (t - t0) / (t1 - t0), q = k * k * (3 - 2 * k);
      ph += TAU * f0 * (f1 / f0) ** q / RATE;
      const v = (Math.sin(ph) + second * Math.sin(ph * 2)) * (v0 + (v1 - v0) * q) * vol, s = Math.round(at * RATE) + i;
      d[s % n] += v; // 林に響く、遠くのこだま
      d[(s + 3300) % n] += v * 0.22; d[(s + 6900) % n] += v * 0.13; d[(s + 11800) % n] += v * 0.07;
    }
  };
  // ホー、ホケキョ
  const uguisu = (d, at, vol, up = 1) => sing(d, at, [[0, 1180, 0], [0.25, 1200, 0.35], [0.95, 1215, 0.8], [1.12, 1215, 0], [1.16, 1700, 0], [1.19, 1750, 0.9], [1.27, 2100, 0.7], [1.3, 2200, 0],
    [1.32, 3500, 0], [1.35, 3750, 1], [1.42, 2600, 0.9], [1.46, 2300, 0.2], [1.5, 2900, 0.9], [1.56, 3050, 0.8], [1.7, 1750, 0.6], [1.8, 1600, 0]].map(([t, f, v]) => [t, f * up, v]), vol, 0.06);
  const cuckoo = (d, at, vol) => sing(d, at, [[0, 640, 0], [0.03, 668, 1], [0.16, 655, 0.8], [0.22, 640, 0], [0.33, 520, 0], [0.38, 532, 1], [0.6, 524, 0.8], [0.74, 515, 0]], vol, 0.16);
  const chirps = (d, list, vol) => { for (const [at, f] of list) sing(d, at, [[0, f, 0], [0.05, f, 1], [0.15, f * 0.84, 0]], vol); };

  buf.spring = make(26, (d) => {
    bed(d, rustle(0.055));
    uguisu(d, 3.2, 0.075); uguisu(d, 14.6, 0.05, 1.05);
    chirps(d, [[8.4, 3300], [8.62, 3500], [8.86, 3150], [20.2, 3400], [20.4, 3500], [20.6, 3350]], 0.022);
  }, 0.24);
  await pause();
  buf.early = make(24, (d) => {
    bed(d, rustle(0.07));
    for (const s of [2.5, 4.1, 5.7, 7.3]) cuckoo(d, s, 0.085);
    for (const s of [15.2, 16.8, 18.4]) cuckoo(d, s, 0.05);
    chirps(d, [[11.2, 2900], [11.45, 3600], [21.6, 3300], [21.8, 3500]], 0.018);
  }, 0.24);
  await pause();
  // 梅雨。葉をたたく雨と、しずく
  buf.rain = make(9, (d) => {
    let a = 0, b = 0, c = 0;
    bed(d, () => { const w = noise(); a += (w - a) * 0.5; b += (a - b) * 0.1; c = c * 0.985 + (noise() > 0.9975 ? noise() * 0.6 : 0); return (a - b) * 0.24 + c * w * 0.6; });
    for (let i = 0; i < 26; i++) { const f = 700 + (noise() + 1) * 600; sing(d, (noise() + 1) * 4.4, [[0, f, 0], [0.004, f, 1], [0.07, f * 1.25, 0]], 0.07 + 0.05 * noise()); }
  }, 0.3);
  await pause();
  // 真夏。ミンミンゼミと、奥のアブラゼミ
  buf.summer = make(15, (d) => {
    let b1 = 0, l1 = 0, b2 = 0, l2 = 0;
    bed(d, (t) => { const h = noise() - l1 - 0.12 * b1; b1 += 1.35 * h; l1 += 1.35 * b1; b1 = Math.max(-9, Math.min(9, b1)); return b1 * 0.02 * (0.75 + 0.25 * Math.sin(t * 190)); });
    const call = (at, vol) => { // ミーン、ミンミンミンミー
      const parts = [[0, 0.95], [1.05, 0.34], [1.45, 0.34], [1.85, 0.34], [2.25, 0.34], [2.65, 0.34], [3.05, 1.5]], from = Math.round(at * RATE);
      for (const [s, len] of parts) {
        const n = Math.round(len * RATE), last = len > 1;
        for (let i = 0; i < n; i++) {
          const t = i / RATE, k = t / len, f = 3950 + 260 * Math.sin(Math.PI * Math.min(1, k * 1.3)) - (last ? 500 * k * k : 0);
          const env = Math.min(1, t / 0.05) * (last ? 1 - k * k : 1 - 0.75 * k ** 3) , buzz = 0.55 + 0.45 * Math.sin(TAU * 118 * t);
          const h = noise() * 0.5 - l2 - 0.1 * b2, g = 2 * Math.sin(Math.PI * f / RATE); b2 += g * h; l2 += g * b2;
          d[(from + Math.round(s * RATE) + i) % d.length] += (Math.sin(TAU * f * t + 1.4 * Math.sin(TAU * 118 * t)) * 0.5 + b2 * 0.16) * env * buzz * vol;
        }
      }
    };
    call(0.8, 0.13); call(5.7, 0.13); call(10.1, 0.07);
  }, 0.26);
  await pause();
  // 台風。うなる風と、たたきつける雨
  buf.typhoon = make(14, (d) => {
    let lo = 0, bd = 0, lo2 = 0, bd2 = 0, a = 0;
    bed(d, (t) => {
      const gust = 0.5 + 0.5 * Math.sin(TAU * t / 7 - 1) * Math.sin(TAU * t / 3.5 + 0.6), w = noise(); a += (w - a) * 0.5;
      const g = 2 * Math.sin(Math.PI * (210 + 260 * gust) / RATE), h = w - lo - 0.10 * bd; bd += g * h; lo += g * bd;
      const g2 = 2 * Math.sin(Math.PI * (560 + 520 * gust) / RATE), h2 = w - lo2 - 0.05 * bd2; bd2 += g2 * h2; lo2 += g2 * bd2;
      return bd * 0.17 * (0.35 + gust) + bd2 * 0.05 * gust * gust + (w - a) * 0.13 * (0.5 + 0.6 * gust);
    });
  }, 0.42);
  await pause();
  // 雪の日。ほとんど無音で、ときどき枝の雪が落ちる
  buf.snow = make(20, (d) => {
    let a = 0, b = 0;
    bed(d, (t) => { a += (noise() - a) * 0.03; b += (a - b) * 0.03; return b * 0.5 * (0.6 + 0.4 * Math.sin(TAU * t / 10)); });
    for (const [at, v] of [[6.3, 0.5], [15.8, 0.3]]) { let q = 0, z = 0; for (let i = 0; i < RATE * 0.9; i++) { const t = i / RATE; q += (noise() - q) * 0.09; z += (noise() - z) * 0.5; d[Math.round(at * RATE) + i] += (q * 1.2 * Math.exp(-((t - 0.32) ** 2) * 190) + z * 0.05 * Math.exp(-((t - 0.22) ** 2) * 50)) * v; } }
  }, 0.16);
  await pause();

  const tune = await compose(RATE, noise, pause);
  buf.music = make(tune.length / RATE, (d) => d.set(tune.subarray(0, d.length)), 0.3);
  loop('music');
  setStage(stage);
}

function loop(name, fade = 0) {
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = buf[name]; s.loop = true; s.connect(g).connect(air);
  if (fade) { g.gain.value = 0; g.gain.setTargetAtTime(1, ctx.currentTime, fade); }
  s.start();
  return { s, g };
}
// 周りの音を、ステージのものに入れ替える
export function setStage(id) {
  stage = id;
  if (!ctx || !buf.music || place?.id === id) return;
  if (place) { place.g.gain.setTargetAtTime(0, ctx.currentTime, 0.2); place.s.stop(ctx.currentTime + 1.2); }
  place = { id, ...loop(id, 0.4) };
}

export function unlock() { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); }
function play(name, vol = 1, rate = 1) {
  if (!ctx || !buf[name]) return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  g.gain.value = vol; s.playbackRate.value = rate; s.buffer = buf[name]; s.connect(g).connect(master); s.start();
}
function airTo(v, tau) {
  if (!ctx) return;
  air.gain.cancelScheduledValues(ctx.currentTime); air.gain.setTargetAtTime(v, ctx.currentTime, tau);
}
export const hush = () => airTo(0, TIME.hush / 4);
export const breathe = (sec = 0.9) => airTo(1, sec);
export const cut = () => play('cut');
export const knock = () => play('knock');
export const tap = (rate) => play('knock', 0.4, rate); // 竹どうしが触れ合う
export const sheath = () => play('sheath', 0.8);
export const isMuted = () => muted;
export function setMuted(v) {
  muted = v;
  try { localStorage.setItem('takekiri.mute', v ? '1' : '0'); } catch {}
  if (ctx) master.gain.setTargetAtTime(v ? 0 : 1, ctx.currentTime, 0.02);
}
document.addEventListener('visibilitychange', () => { if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); });
