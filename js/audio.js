// 音はすべて計算で作る（素材ファイルなし）。prepare() が終わるまでゲームは始められない。
import { TIME } from './config.js';

const RATE = 22050;
let ctx, master, air, muted = false;
const buf = {};
try { muted = localStorage.getItem('takekiri.mute') === '1'; } catch {}

const pause = () => new Promise((r) => setTimeout(r)); // 画面を止めないよう小分けにする
function make(sec, fill, peak = 0) {
  const b = ctx.createBuffer(1, Math.round(sec * RATE), RATE);
  const d = b.getChannelData(0);
  fill(d);
  if (peak) { let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= peak / m; } // 音割れを防ぐ
  return b;
}

export async function prepare() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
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

  // 朝の竹林。葉ずれと、遠くの鳥
  buf.grove = make(12, (d) => {
    let a = 0, b = 0;
    const n = d.length;
    for (let i = 0; i < n; i++) {
      const t = i / RATE, w = noise(); a += (w - a) * 0.4; b += (a - b) * 0.08;
      const wrap = Math.min(1, i / RATE, (n - i) / RATE);
      d[i] = (a - b) * 0.075 * (0.55 + 0.45 * Math.sin(TAU * t / 6) * Math.sin(TAU * t / 4)) * (0.4 + 0.6 * wrap);
    }
    const chirp = (at, f0, f1, len, vol) => {
      let ph = 0; const s = Math.round(at * RATE), m = Math.round(len * RATE);
      for (let i = 0; i < m; i++) { const k = i / m; ph += TAU * (f0 + (f1 - f0) * k) / RATE; d[s + i] += Math.sin(ph) * Math.sin(Math.PI * k) ** 2 * vol; }
    };
    for (const [at, f] of [[1.4, 3300], [1.62, 3500], [1.86, 3150], [5.2, 2700], [5.42, 3900], [8.7, 3400], [8.9, 3500], [9.1, 3350], [9.3, 3600]]) chirp(at, f, f * 0.84, 0.15, 0.045);
  }, 0.22);
  const src = ctx.createBufferSource();
  src.buffer = buf.grove; src.loop = true; src.connect(air); src.start();
}

export function unlock() { if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); }
function play(name, vol = 1) {
  if (!ctx || !buf[name]) return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  g.gain.value = vol; s.buffer = buf[name]; s.connect(g).connect(master); s.start();
}
function airTo(v, tau) {
  if (!ctx) return;
  air.gain.cancelScheduledValues(ctx.currentTime); air.gain.setTargetAtTime(v, ctx.currentTime, tau);
}
export const hush = () => airTo(0, TIME.hush / 4);
export const breathe = (sec = 0.9) => airTo(1, sec);
export const cut = () => play('cut');
export const knock = () => play('knock');
export const sheath = () => play('sheath', 0.8);
export const isMuted = () => muted;
export function setMuted(v) {
  muted = v;
  try { localStorage.setItem('takekiri.mute', v ? '1' : '0'); } catch {}
  if (ctx) master.gain.setTargetAtTime(v ? 0 : 1, ctx.currentTime, 0.02);
}
document.addEventListener('visibilitychange', () => { if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); });
