// BGM。都節（みやこぶし）の音階で、箏と尺八ふうの音を間を空けて鳴らす。すべて計算
const D = 146.83, SCALE = [0, 1, 5, 7, 8]; // レ・ミ♭・ソ・ラ・シ♭
const hz = (n) => D * 2 ** ((Math.floor(n / 5) * 12 + SCALE[((n % 5) + 5) % 5]) / 12);
export const BEAT = 0.92, BEATS = 40, LENGTH = BEAT * BEATS;
// [拍, 音の番号, 強さ]
export const KOTO = [
  [0, 0, 0.7], [0.03, 5, 0.6], [1, 8, 0.6], [1.5, 7, 0.45], [2, 6, 0.6], [3.5, 5, 0.5],
  [5, 3, 0.5], [5.5, 4, 0.45], [6, 5, 0.65], [8, 3, 0.6], [8.03, 8, 0.45],
  [10, 10, 0.7], [10.5, 9, 0.5], [11, 8, 0.6], [12, 6, 0.45], [12.5, 7, 0.45], [13, 8, 0.6], [15, 3, 0.5],
  [16, 5, 0.55], [16.25, 6, 0.4], [16.5, 7, 0.4], [16.75, 8, 0.45], [17, 10, 0.7], [19, 8, 0.45],
  [20, 0, 0.7], [20.03, 7, 0.55], [21.5, 6, 0.45], [22, 5, 0.6], [24, 3, 0.55], [24.5, 5, 0.45], [25, 6, 0.6],
  [27, 8, 0.6], [27.5, 9, 0.4], [28, 10, 0.6], [30, 11, 0.55], [30.5, 10, 0.5], [31, 8, 0.6],
  [32.5, 7, 0.5], [33, 6, 0.55], [34, 5, 0.6], [36, 0, 0.6], [36.04, 3, 0.5], [36.08, 5, 0.55],
];
// [拍, 音の番号, 長さ（拍）]
export const FLUTE = [[2.5, 8, 4], [10.5, 10, 3], [17.5, 8, 4], [25.5, 6, 3], [31.5, 5, 4.2]];

export async function compose(rate, noise, rest) {
  const n = Math.round(LENGTH * rate), out = new Float32Array(n);
  for (const [k, [beat, note, vol]] of KOTO.entries()) { // 弦をはじく音（カープラス・ストロング法）
    const f = hz(note), len = rate / f, size = Math.floor(len), frac = len - size, line = new Float32Array(size + 1);
    let lp = 0; for (let i = 0; i <= size; i++) { lp += (noise() - lp) * (0.35 + vol * 0.35); line[i] = lp; }
    const at = Math.round(beat * BEAT * rate), m = Math.round(rate * 3.4); let p = 0, was = 0;
    for (let i = 0; i < m; i++) {
      const q = (p + 1) % (size + 1), v = line[p] * (1 - frac) + line[q] * frac;
      line[p] = (v * 0.56 + was * 0.44) * 0.9975; was = v; p = q;
      out[(at + i) % n] += v * vol * Math.min(1, (m - i) / (rate * 0.5));
    }
    if (k % 12 === 11) await rest();
  }
  for (const [beat, note, beats] of FLUTE) { // 息の混じった、ゆっくり揺れる音
    const f = hz(note) , m = Math.round(beats * BEAT * rate), at = Math.round(beat * BEAT * rate); let ph = 0, br = 0;
    for (let i = 0; i < m; i++) {
      const t = i / rate, k = i / m, bend = 1 - 0.045 * Math.exp(-t * 7), vib = 1 + 0.006 * Math.sin(t * 27) * Math.min(1, Math.max(0, t - 0.7));
      ph += 2 * Math.PI * f * bend * vib / rate; br += (noise() - br) * 0.25;
      const env = Math.min(1, t / 0.28) * Math.min(1, (1 - k) * 2.2) * (0.8 + 0.2 * Math.sin(t * 3));
      out[(at + i) % n] += (Math.sin(ph) + 0.22 * Math.sin(ph * 2) + 0.08 * Math.sin(ph * 3) + br * 0.35) * env * 0.075;
    }
    await rest();
  }
  for (const [sec, g] of [[0.21, 0.22], [0.37, 0.15], [0.59, 0.1]]) { // 広がり
    const d = Math.round(sec * rate), dry = out.slice(); for (let i = 0; i < n; i++) out[i] += dry[(i - d + n) % n] * g;
  }
  return out;
}
