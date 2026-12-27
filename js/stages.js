// ステージ。季節の順。air は霞の色（暗い側・明るい側）、sun と amb は日差しと空の明るさ
export const STAGES = [
  { id: 'spring', air: [[0.72, 0.77, 0.60], [0.96, 0.93, 0.81]], sun: [1, 0.95, 0.86], amb: [1, 1, 1], fx: 1 },
  { id: 'early', air: [[0.60, 0.75, 0.44], [0.95, 0.97, 0.70]], sun: [1.12, 1.12, 0.9], amb: [0.98, 1.08, 0.88], fx: 0 },
  { id: 'rain', air: [[0.47, 0.56, 0.52], [0.66, 0.73, 0.69]], sun: [0.12, 0.13, 0.13], amb: [0.98, 1.06, 1.06], wet: 1, fx: 2 },
  { id: 'summer', air: [[0.50, 0.67, 0.38], [1, 0.98, 0.76]], sun: [1.3, 1.22, 1.0], amb: [0.92, 0.98, 0.86], fx: 0 },
  { id: 'typhoon', air: [[0.33, 0.39, 0.37], [0.53, 0.58, 0.53]], sun: [0.06, 0.07, 0.07], amb: [0.80, 0.88, 0.90], wet: 1, fx: 4, sway: 0.17 },
  { id: 'snow', air: [[0.70, 0.76, 0.82], [0.93, 0.95, 0.97]], sun: [0.34, 0.35, 0.38], amb: [1.10, 1.14, 1.20], snow: 1, fx: 3 },
];
// 台風の揺れ。強く揺れたあと、必ず一瞬止まる
export const SWAY = { cycle: 3.6, still: 0.9, speed: 4.4 };
export function swayAt(t) {
  const c = t % SWAY.cycle, on = SWAY.cycle - SWAY.still;
  if (c >= on) return 0;
  return Math.sin(Math.PI * c / on) ** 0.7 * Math.sin(c * Math.PI * 2 * Math.round(on * SWAY.speed / 6.283) / on);
}
