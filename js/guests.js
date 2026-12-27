// 客5人。注文と、どれだけ注文どおりかの計算。画面には触らない
// kinds は、3本それぞれの竹の種類（config.js の KINDS）
export const GUESTS = [
  { id: 'granny', kinds: ['straight', 'straight', 'thick'] },
  { id: 'soba', kinds: ['straight', 'lean', 'thick'] },
  { id: 'monk', kinds: ['thick', 'lean', 'straight'] },
  { id: 'kid', kinds: ['knotty', 'windy', 'knotty'] },
  { id: 'oni', kinds: ['knotty', 'lean', 'knotty'] },
];
const clamp = (v) => Math.min(1, Math.max(0, v));
const mean = (cuts, f) => cuts.reduce((s, c) => s + f(c), 0) / cuts.length;

// 変な顔の度合い。大口と、二重の口がいちばん変
const odd = (c) => (c.face === 'double' ? 1 : c.at > 0.3 ? 0.95 : { smirk: 0.75, blank: 0.45, calm: 0.4, smile: 0.25 }[c.face]);
// 笑っていない度合い。口がなければ満点
const stern = (c) => (c.at === null ? (c.face === 'calm' ? 0.85 : 1) : { calm: 0.45, smirk: 0.2, smile: 0, double: 0 }[c.face]);

// 注文どおりの度合い（0〜1）。cuts は { face, smile, deg, at } の3本
export function pleased(id, cuts) {
  const kinds = new Set(cuts.map((c) => c.face)).size;
  switch (id) {
    case 'granny': return 0.45 + 0.55 * mean(cuts, (c) => c.smile);          // 何でも喜ぶ
    case 'soba': return [1, 0.5, 0.15][kinds - 1];                           // 3本とも同じ顔
    case 'monk': return mean(cuts, (c) => clamp((26 - c.deg) / 19));         // 真横の「寸胴」
    case 'kid': return clamp(mean(cuts, odd) + (kinds === 3 ? 0.12 : 0));    // 変な顔
    case 'oni': return mean(cuts, stern);                                    // 笑わない顔
  }
}
// いま斬った1本が、注文から大きく外れたか
export function missed(id, cuts) {
  const c = cuts[cuts.length - 1];
  switch (id) {
    case 'granny': return c.smile < 0.35;
    case 'soba': return c.face !== cuts[0].face;
    case 'monk': return c.deg > 18;
    case 'kid': return odd(c) < 0.5;
    case 'oni': return stern(c) < 0.5;
  }
}
export const HAPPY = 0.68; // これ以上で、客は大喜び

// 客の似顔絵
const wrap = (bg, s) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="128" height="128"><defs><clipPath id="c"><circle cx="32" cy="32" r="32"/></clipPath></defs><g clip-path="url(#c)"><rect width="64" height="64" fill="${bg}"/>${s}</g></svg>`;
const eyes = (y, d = 8) => `<circle cx="${32 - d}" cy="${y}" r="2" fill="#2b1c14"/><circle cx="${32 + d}" cy="${y}" r="2" fill="#2b1c14"/>`;
const line = (d, w = 2, c = '#2b1c14') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const PORTRAITS = {
  granny: wrap('#c9d7b4', `<path d="M10 66c2-14 12-18 22-18s20 4 22 18z" fill="#6b5a7d"/><path d="M26 48l6 9 6-9z" fill="#f4ecd8"/><circle cx="32" cy="11" r="8" fill="#d9d6d0"/><circle cx="32" cy="31" r="18" fill="#dedbd5"/><ellipse cx="32" cy="35" rx="15" ry="15.500" fill="#f0cfae"/><path d="M17 31c2-10 8-13 15-13s13 3 15 13c-6-4-9-8-15-8s-9 4-15 8z" fill="#dedbd5"/>${line('M21 34q3-3 6 0M37 34q3-3 6 0')}${line('M25 41q7 6 14 0')}<circle cx="20.500" cy="40" r="2.500" fill="#e79f86" opacity=".7"/><circle cx="43.500" cy="40" r="2.500" fill="#e79f86" opacity=".7"/>`),
  soba: wrap('#d8c9a4', `<path d="M8 66c2-14 12-18 24-18s22 4 24 18z" fill="#f6f3ea"/>${line('M25 49l7 9 7-9', 2.5, '#28466e')}<ellipse cx="32" cy="33" rx="16" ry="17" fill="#e8b88c"/><path d="M15 27c0-14 34-14 34 0v3H15z" fill="#28466e"/><path d="M15 26h34v4H15z" fill="#f6f3ea"/>${eyes(35)}${line('M19 31l7 1M45 31l-7 1', 2.5)}<path d="M23 42q9-5 18 0-4 1-9 0-5 1-9 0z" fill="#3a271b"/>${line('M27 46q5 3 10 0')}`),
  monk: wrap('#cfc6d6', `<path d="M8 66c2-15 12-19 24-19s22 4 24 19z" fill="#3b3440"/><path d="M22 49l22 17H30L18 52z" fill="#b8792c"/><ellipse cx="32" cy="29" rx="16" ry="19" fill="#eec39d"/><path d="M20 17q8-7 16-5" fill="none" stroke="#fff" stroke-width="3" opacity=".45" stroke-linecap="round"/>${line('M21 30q3.500 2.500 7 0M36 30q3.500 2.500 7 0')}${line('M20 25q4-2 8-1M44 25q-4-2-8-1', 2.5, '#5a4636')}${line('M28 40h8')}`),
  kid: wrap('#f3d38a', `<path d="M12 66c2-13 10-16 20-16s18 3 20 16z" fill="#c8321f"/><ellipse cx="32" cy="35" rx="17" ry="16" fill="#f3c9a0"/><path d="M14 33c-1-22 37-22 36 0-3-4-5-8-8-9l-2 4-4-5-4 5-4-5-3 5-3-4c-4 1-6 5-8 9z" fill="#3a261a"/>${eyes(35)}<path d="M24 41h16c0 11-16 11-16 0z" fill="#7d2618"/><path d="M27 41h10v2.500H27z" fill="#fff"/><circle cx="19.500" cy="41" r="2.500" fill="#e88b74"/><circle cx="44.500" cy="41" r="2.500" fill="#e88b74"/>`),
  oni: wrap('#584a55', `<path d="M6 66c2-14 12-18 26-18s24 4 26 18z" fill="#a52c1c"/><path d="M17 18L13 3l12 10zM47 18L51 3 39 13z" fill="#f2deb0"/><path d="M12 30C8 10 56 10 52 30l3 10-7-3v-9H16v9l-7 3z" fill="#2c1c1a"/><ellipse cx="32" cy="34" rx="17" ry="17" fill="#d2402b"/><path d="M15 29c3-12 31-12 34 0-6-6-9-4-12-7-4 3-6 3-10 0-3 3-6 1-12 7z" fill="#2c1c1a"/><circle cx="24.500" cy="34" r="3.500" fill="#fff5d6"/><circle cx="39.500" cy="34" r="3.500" fill="#fff5d6"/><circle cx="25" cy="34.500" r="1.700" fill="#1d1210"/><circle cx="39" cy="34.500" r="1.700" fill="#1d1210"/>${line('M18 27l10 4M46 27l-10 4', 3.5, '#1d1210')}${line('M23 45q9-5 18 0', 2.5, '#3b0f0a')}<path d="M24 45l2.500-5.500L29 43.500zM40 45l-2.500-5.500L35 43.500z" fill="#fff5d6"/>`),
};
for (const k in PORTRAITS) PORTRAITS[k] = 'data:image/svg+xml,' + encodeURIComponent(PORTRAITS[k].replace(/(\.\d)00\b/g, '$1'));
