// 客の玄関の絵。1枚の板に描いて、門松の後ろに立てる。左端の帯は無地の壁（横長の画面で繰り返す）
export const HOUSE = { size: 22, z: -4.2 }; // 竹の半径を1とした大きさ
export function paintHouse(c, id, rnd) {
  const S = c.canvas.width, u = S / HOUSE.size, X = (x) => (x + 11) * u, Y = (y) => S - y * u;
  const box = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(X(x), Y(y + h), w * u, h * u); };
  const shade = (x, y, w, h, a, b, down = true) => { const g = down ? c.createLinearGradient(0, Y(y + h), 0, Y(y)) : c.createLinearGradient(X(x), 0, X(x + w), 0); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(X(x), Y(y + h), w * u, h * u); };
  // 木の板。木目と、板の継ぎ目
  const wood = (x, y, w, h, color, plank = 0, upright = true) => {
    c.save(); c.beginPath(); c.rect(X(x), Y(y + h), w * u, h * u); c.clip(); box(x, y, w, h, color);
    const n = (upright ? w : h) * 26;
    for (let i = 0; i < n; i++) {
      c.fillStyle = rnd() < 0.55 ? `rgba(20,10,2,${0.04 + rnd() * 0.16})` : `rgba(255,232,190,${0.03 + rnd() * 0.10})`;
      const at = rnd(), t = 0.5 + rnd() * 1.6, from = rnd() * 0.6 - 0.2, len = 0.3 + rnd() * 0.9;
      if (upright) c.fillRect(X(x + at * w), Y(y + h) + from * h * u, t, len * h * u); else c.fillRect(X(x) + from * w * u, Y(y + at * h), len * w * u, t);
    }
    if (plank) for (let p = plank; p < (upright ? w : h) - 0.05; p += plank) {
      c.fillStyle = 'rgba(12,6,2,.6)'; if (upright) c.fillRect(X(x + p), Y(y + h), 2.2, h * u); else c.fillRect(X(x), Y(y + p), w * u, 2.2);
      c.fillStyle = 'rgba(255,235,200,.14)'; if (upright) c.fillRect(X(x + p) + 2.2, Y(y + h), 1.4, h * u); else c.fillRect(X(x), Y(y + p) + 2.2, w * u, 1.4);
    }
    c.restore();
  };
  const plaster = (x, y, w, h, color) => {
    box(x, y, w, h, color);
    for (let i = 0; i < w * h * 5; i++) { const r = (0.1 + rnd() * 0.8) * u, px = X(x + rnd() * w), py = Y(y + rnd() * h), g = c.createRadialGradient(px, py, 0, px, py, r); const k = rnd() < 0.5 ? '40,28,14' : '255,248,226'; g.addColorStop(0, `rgba(${k},.07)`); g.addColorStop(1, `rgba(${k},0)`); c.fillStyle = g; c.fillRect(px - r, py - r, r * 2, r * 2); }
  };
  const post = (x, y, w, h, color) => { wood(x, y, w, h, color); shade(x, y, w, h, 'rgba(255,236,200,.18)', 'rgba(10,5,0,.42)', false); };
  // 格子戸。奥の明かりが紙を透ける
  const lattice = (x, y, w, h, panels, frame, paper, nx, ny) => {
    const pw = w / panels;
    for (let i = 0; i < panels; i++) {
      const px = x + i * pw, g = c.createRadialGradient(X(px + pw / 2), Y(y + h * 0.55), 0, X(px + pw / 2), Y(y + h * 0.55), h * 0.6 * u);
      g.addColorStop(0, paper[0]); g.addColorStop(1, paper[1]); c.fillStyle = g; c.fillRect(X(px), Y(y + h), pw * u, h * u);
      for (let k = 1; k < nx; k++) wood(px + pw * k / nx - 0.05, y, 0.1, h, frame);
      for (let k = 1; k < ny; k++) wood(px, y + h * k / ny - 0.05, pw, 0.1, frame, 0, false);
      wood(px, y, pw, h * 0.16, frame, 0, false); wood(px, y + h - 0.25, pw, 0.25, frame, 0, false); post(px, y, 0.24, h, frame); post(px + pw - 0.24, y, 0.24, h, frame);
      shade(px, y, 0.6, h, 'rgba(10,5,0,.28)', 'rgba(10,5,0,0)', false);
    }
  };
  const studs = (x, y, w, h, nx, ny, color) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const px = X(x + w * (i + 0.5) / nx), py = Y(y + h * (j + 0.5) / ny), r = 0.2 * u, g = c.createRadialGradient(px - r * 0.3, py - r * 0.4, 0, px, py, r); g.addColorStop(0, color); g.addColorStop(1, '#15100c'); c.fillStyle = g; c.beginPath(); c.arc(px, py, r, 0, 7); c.fill(); } };
  const lantern = (x, y, text, color) => {
    const g = c.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), 1.5 * u); g.addColorStop(0, '#ffe2a0'); g.addColorStop(0.75, color); g.addColorStop(1, '#4a1208');
    const halo = c.createRadialGradient(X(x), Y(y), u, X(x), Y(y), 3.4 * u); halo.addColorStop(0, 'rgba(255,190,90,.35)'); halo.addColorStop(1, 'rgba(255,190,90,0)'); c.fillStyle = halo; c.fillRect(X(x - 3.4), Y(y + 3.4), 6.8 * u, 6.8 * u);
    c.fillStyle = g; c.beginPath(); c.ellipse(X(x), Y(y), 0.95 * u, 1.3 * u, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(60,14,4,.35)'; c.lineWidth = 1.5; for (let k = -4; k <= 4; k++) { const e = Math.sqrt(1 - (k / 5) ** 2) * 0.95; c.beginPath(); c.ellipse(X(x), Y(y + k * 0.26), e * u, 0.07 * u, 0, 0, Math.PI); c.stroke(); }
    box(x - 0.5, y + 1.2, 1, 0.22, '#1c130d'); box(x - 0.5, y - 1.42, 1, 0.22, '#1c130d');
    c.fillStyle = '#2a0d06'; c.font = `900 ${0.95 * u}px "Hiragino Mincho ProN","Noto Serif JP",serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    [...text].forEach((t, i) => c.fillText(t, X(x), Y(y + (text.length - 1) * 0.46 - i * 0.92)));
  };
  const eaves = (y, color) => { wood(-11, y, 22, 22 - y, color, 1.1); shade(-11, y, 22, 22 - y, 'rgba(0,0,0,.75)', 'rgba(0,0,0,.35)'); wood(-11, y - 0.5, 22, 0.6, color, 0, false); shade(-11, y - 3.6, 22, 3.1, 'rgba(12,8,2,.62)', 'rgba(12,8,2,0)'); };
  const sill = () => { box(-11, 0, 22, 0.55, '#77756c'); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${rnd() < 0.5 ? '20,20,16' : '240,238,224'},.12)`; c.fillRect(X(-11 + rnd() * 22), Y(rnd() * 0.55), 3 + rnd() * 9, 2 + rnd() * 3); } box(-11, 0.5, 22, 0.05, 'rgba(255,255,240,.35)'); };
  const dx = -1.3, dw = 9, dh = 10;

  if (id === 'granny') {
    plaster(-11, 0, 22, 14, '#b79a68'); wood(-11, 0.5, 22, 3.6, '#5b3d24', 0.62, false); wood(-11, 4.05, 22, 0.3, '#3f2917', 0, false);
    lattice(dx, 0.5, dw, dh, 4, '#4d321d', ['#fff0c4', '#d9b67c'], 4, 7);
    for (const x of [-7.6, dx - 0.55, dx + dw]) post(x, 0.5, 0.55, 12, '#412a18'); wood(-11, dh + 0.5, 22, 0.6, '#412a18', 0, false); eaves(12.2, '#3a2616');
    // 軒先の干し柿
    for (let i = 0; i < 4; i++) { const x = -6.4 + i * 1.15; c.strokeStyle = '#c9b184'; c.lineWidth = 2; c.beginPath(); c.moveTo(X(x), Y(11.8)); c.lineTo(X(x), Y(6.4)); c.stroke(); for (let k = 0; k < 6; k++) { const y = 10.9 - k * 0.85, g = c.createRadialGradient(X(x - 0.1), Y(y + 0.12), 0, X(x), Y(y), 0.36 * u); g.addColorStop(0, '#ffab54'); g.addColorStop(1, '#a8420f'); c.fillStyle = g; c.beginPath(); c.ellipse(X(x), Y(y), 0.3 * u, 0.36 * u, 0, 0, 7); c.fill(); } }
  } else if (id === 'soba') {
    wood(-11, 0, 22, 14, '#4a3120', 0.7); lattice(dx, 0.5, dw, dh, 4, '#2e1d12', ['#ffe3a2', '#c98f46'], 7, 3);
    for (const x of [-7.6, dx - 0.6, dx + dw]) post(x, 0.5, 0.6, 12, '#2b1b11'); wood(-11, dh + 0.5, 22, 0.7, '#2b1b11', 0, false);
    [' ', 'そ', 'ば', ' '].forEach((t, i) => { const w = dw / 4, x = dx + i * w; shade(x + 0.05, 7.1, w - 0.1, 3.5, '#22406b', '#1a3154'); for (let k = 0; k < 5; k++) shade(x + 0.05 + k * w / 5, 7.1, w / 5, 3.5, 'rgba(255,255,255,.09)', 'rgba(0,0,0,.2)', false); c.fillStyle = '#f3ecd9'; c.font = `900 ${1.5 * u}px "Hiragino Mincho ProN","Noto Serif JP",serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, X(x + w / 2), Y(8.8)); });
    box(dx - 0.4, 10.5, dw + 0.8, 0.16, '#c9a45c'); eaves(12.2, '#291a10'); lantern(-4.3, 8.4, 'そば', '#d8401f');
  } else if (id === 'monk') {
    plaster(-11, 0, 22, 14, '#ddd7c6'); wood(-11, 3.2, 22, 0.45, '#4b3524', 0, false); wood(-11, 0.5, 22, 0.7, '#4b3524', 0, false);
    for (const i of [0, 1]) { wood(dx + i * dw / 2, 0.5, dw / 2, dh, '#6d4c30', 0.9); for (const y of [2, 5.3, 8.8]) wood(dx + i * dw / 2, y, dw / 2, 0.5, '#553820', 0, false); shade(dx + i * dw / 2, 0.5, dw / 2, dh, 'rgba(0,0,0,.05)', 'rgba(0,0,0,.35)', false); }
    studs(dx, 2, dw, 0.5, 12, 1, '#a99a72'); studs(dx, 5.3, dw, 0.5, 12, 1, '#a99a72'); studs(dx, 8.8, dw, 0.5, 12, 1, '#a99a72');
    for (const x of [-8.2, dx - 1.2, dx + dw]) post(x, 0.4, 1.2, 13, '#5b3d27'); wood(-11, dh + 0.5, 22, 1.1, '#5b3d27', 0, false); eaves(12.9, '#442e1d');
  } else if (id === 'kid') {
    plaster(-11, 0, 22, 14, '#e4cfa0'); wood(-11, 0.5, 22, 2.4, '#8a5f39', 0.8);
    lattice(dx, 0.5, dw, dh, 2, '#75502f', ['#f6f8ea', '#b9d0cb'], 3, 5); for (const x of [-7.6, dx - 0.5, dx + dw]) post(x, 0.5, 0.5, 12, '#75502f'); wood(-11, dh + 0.5, 22, 0.55, '#75502f', 0, false); eaves(12.2, '#5d402a');
    // 風車と、まり
    const pin = (x, y, r, k) => { c.strokeStyle = '#d9c28d'; c.lineWidth = 4; c.beginPath(); c.moveTo(X(x), Y(y)); c.lineTo(X(x + 0.2), Y(0.3)); c.stroke(); for (let i = 0; i < 6; i++) { c.save(); c.translate(X(x), Y(y)); c.rotate(i * Math.PI / 3 + k); c.fillStyle = ['#d8371f', '#f4b52b', '#3a7dbb'][i % 3]; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(r * u * 0.2, -r * u * 0.7, r * u, -r * u * 0.25); c.lineTo(0, 0); c.fill(); c.restore(); } c.fillStyle = '#fff4d0'; c.beginPath(); c.arc(X(x), Y(y), 5, 0, 7); c.fill(); };
    pin(-4.6, 6.4, 1.25, 0.2); pin(-6.2, 4.9, 1.05, 0.7); pin(-3.2, 4.4, 0.95, 1.1);
    const g = c.createRadialGradient(X(5.6), Y(1.5), 0, X(5.8), Y(1.2), 0.9 * u); g.addColorStop(0, '#ff8a6b'); g.addColorStop(1, '#a11c12'); c.fillStyle = g; c.beginPath(); c.arc(X(5.8), Y(1.2), 0.85 * u, 0, 7); c.fill(); c.strokeStyle = '#ffdf8a'; c.lineWidth = 5; for (const k of [0.3, 0.75]) { c.beginPath(); c.ellipse(X(5.8), Y(1.2), 0.85 * u * k, 0.85 * u, 0.4, 0, 7); c.stroke(); }
  } else {
    // 鬼の岩屋
    box(-11, 0, 22, 22, '#3d3a40');
    for (let i = 0; i < 420; i++) { const x = X(-12 + rnd() * 24), y = Y(rnd() * 22), r = (0.5 + rnd() * 1.7) * u, n = 6 + (rnd() * 3 | 0), t = rnd() * 6, g = c.createLinearGradient(x - r * 0.5, y - r, x + r * 0.4, y + r), l = 74 + rnd() * 50 | 0; g.addColorStop(0, `rgb(${l + 26},${l + 22},${l + 22})`); g.addColorStop(1, `rgb(${l * 0.42 | 0},${l * 0.38 | 0},${l * 0.44 | 0})`); c.fillStyle = g; c.beginPath(); for (let k = 0; k < n; k++) { const a = t + k / n * 6.283, q = r * (0.7 + rnd() * 0.35); c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill(); }
    for (const i of [0, 1]) { wood(dx + i * dw / 2, 0.5, dw / 2, dh, '#8d2417', 1.1); shade(dx + i * dw / 2, 0.5, dw / 2, dh, 'rgba(0,0,0,0)', 'rgba(0,0,0,.45)', false); for (const y of [1.6, 5, 8.6]) box(dx + i * dw / 2, y, dw / 2, 0.75, '#1d191b'); }
    for (const y of [1.6, 5, 8.6]) studs(dx, y, dw, 0.75, 10, 1, '#d8c48c');
    for (const x of [dx - 1.1, dx + dw]) post(x, 0.3, 1.1, 11, '#2a1c1a'); wood(dx - 1.8, dh + 0.5, dw + 3.6, 1.2, '#2a1c1a', 0, false);
    for (const [x, k] of [[dx - 0.6, -1], [dx + dw + 0.6, 1]]) { c.fillStyle = '#e9d5a4'; c.beginPath(); c.moveTo(X(x - 0.7), Y(11.7)); c.quadraticCurveTo(X(x + k * 0.3), Y(13.2), X(x + k * 1.6), Y(14.6)); c.quadraticCurveTo(X(x + k * 1.4), Y(12.6), X(x + 0.7), Y(11.7)); c.fill(); }
    lantern(-4.7, 7.6, '鬼', '#c23a1c');
  }
  sill();
}
