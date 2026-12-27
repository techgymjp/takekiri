// 端末の速さに合わせて、描く細かさの段（scene.js の LEVELS）を決める。画面には触らない
export const PACE = {
  size: 30,       // これだけのコマをまとめて、真ん中の値で判断する。一瞬の引っかかりには反応しない
  late: 0.0225,   // 1コマがこれより長ければ、1段軽くする（毎秒45コマより遅い）
  very: 0.045,    // これより長ければ、2段まとめて軽くする
  gain: 0.93,     // 軽くしても、これより縮まなければ効いていない
  days: 7,        // 覚えた段を使い続ける日数。過ぎたら最初から測り直す
  top: 4,
};
const KEY = 'takekiri.pace';

// 記録がない端末の見立て。メモリーかCPUが少なければ、軽めから始める
export function guess(nav = globalThis.navigator || {}) {
  const mem = nav.deviceMemory || 8, cpu = nav.hardwareConcurrency || 8;
  return mem <= 2 || cpu <= 2 ? 2 : mem <= 3 ? 1 : 0;
}
export function createPace({ store = safe(), now = Date.now(), nav } = {}) {
  let level = guess(nav), times = [], before = null, settled = false;
  try { const was = JSON.parse(store.getItem(KEY)); if (was && now - was.at < PACE.days * 864e5 && was.level >= 0 && was.level <= PACE.top) level = was.level | 0; } catch {}
  const save = () => { try { store.setItem(KEY, JSON.stringify({ level, at: now })); } catch {} };
  const move = (to) => { level = Math.min(PACE.top, Math.max(0, to)); times = []; save(); return level; };
  return {
    get level() { return level; },
    // 1コマの長さ（秒）を伝える。段を変えるときだけ、新しい段を返す
    note(sec) {
      if (settled || !(sec > 0) || sec > 0.5) return null;
      times.push(sec);
      if (times.length < PACE.size) return null;
      const mid = times.sort((a, b) => a - b)[times.length >> 1]; times = [];
      if (before && mid > before.mid * PACE.gain) {
        // 省電力などで毎秒30コマに抑えられている端末。軽くしても速くならないので、元の細かさへ戻す
        if (mid > 0.031 && mid < 0.036) { settled = true; return move(before.level); }
      }
      if (mid <= PACE.late || level >= PACE.top) { before = null; return null; }
      before = { mid, level };
      return move(level + (mid > PACE.very ? 2 : 1));
    },
  };
}
function safe() { try { return globalThis.localStorage || { getItem: () => null, setItem() {} }; } catch { return { getItem: () => null, setItem() {} }; } }
