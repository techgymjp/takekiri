import { makeBamboo, cutPlane, crosses, mouths, faceOf } from './bamboo.js';
import { createStage } from './scene.js';
import { TIME } from './config.js';
import * as audio from './audio.js';
import { t, LANGS, getLang, setLang, detectLang } from './i18n.js';

const GAME_URL = 'https://techgymjp.github.io/takekiri/';
const $ = (id) => document.getElementById(id);
const pc = matchMedia('(hover: hover) and (pointer: fine)').matches;
document.body.classList.toggle('pc', pc);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

setLang(detectLang());
$('lang').innerHTML = LANGS.map((l) => `<option value="${l.id}">${l.label}</option>`).join('');
$('lang').onchange = (e) => { setLang(e.target.value); try { localStorage.setItem('takekiri.lang', getLang()); } catch {} paintText(); };
let loaded = false;
function paintText() {
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-label]')) el.setAttribute('aria-label', t(el.dataset.label));
  $('start').textContent = t(loaded ? 'start' : 'loading');
  $('lang').value = getLang();
  document.title = t('name');
}
paintText();

const stage = createStage($('view'), !pc);

/* ---- 進み方。title → rise → ready → cut → face → sink → rise … ---- */
let mode = 'title', clock = 0, bamboo, face, knocked = false, seen = 0, hintOn = true, from = null, held = false;

function go(next) {
  mode = next; clock = 0;
  document.body.dataset.mode = next;
  $('title').hidden = next !== 'title';
  $('result').hidden = next !== 'face';
  $('home').hidden = next === 'title';
  $('hint').hidden = !(hintOn && next === 'ready');
}
function strike(a, b) {
  const p = cutPlane(stage.eye(), a, b), m = mouths(bamboo, p);
  face = faceOf(bamboo, p);
  stage.slice(p, m.map((x) => x.node));
}
function showTitle() {
  // 題名の後ろで、笑った竹を1本見せる
  stage.raise(0); stage.aim(0); stage.camera.updateMatrixWorld();
  bamboo = { nodes: [{ y: -3, tx: 0, tz: 0.1 }, { y: 0.9, tx: 0, tz: 0.12 }, { y: 5, tx: 0, tz: 0 }] };
  stage.plant(bamboo);
  strike({ x: -1.5, y: -0.55, z: 0 }, { x: 1.5, y: 2.45, z: 0 });
  stage.pose(9); stage.turn(1); stage.aim(1, 1.22);
  go('title');
}
function nextBamboo() { audio.breathe(); go('sink'); }

function step(dt) {
  clock += dt;
  if (mode === 'sink') {
    const k = Math.min(1, clock / TIME.sink);
    stage.raise(-16 * k * k);
    if (k === 1) { bamboo = makeBamboo(); stage.plant(bamboo); stage.aim(0); stage.raise(-16); go('rise'); }
  } else if (mode === 'rise') {
    const k = Math.min(1, clock / TIME.rise);
    stage.raise(-16 * (1 - k) ** 3);
    if (k === 1) go('ready');
  } else if (mode === 'cut') {
    stage.pose(clock);
    const hit = TIME.beat + TIME.fall;
    if (clock >= hit && !knocked) { knocked = true; audio.knock(); audio.breathe(1.4); }
    const k = Math.min(1, Math.max(0, (clock - hit) / TIME.turn));
    if (k > 0) { stage.turn(k); stage.aim(k * k * (3 - 2 * k)); }
    if (k === 1) { seen++; go('face'); }
  } else if (mode === 'face' && clock < 2) stage.pose(TIME.beat + TIME.fall + TIME.turn + clock);
}

/* ---- 一筆 ---- */
const line = $('line'), flash = $('flash');
function lay(el, a, b, over = 0) {
  const len = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
  el.style.width = `${len + over * 2}px`;
  el.style.transform = `translate(${a.x - Math.cos(ang) * over}px, ${a.y - Math.sin(ang) * over}px) rotate(${ang}rad)`;
}
const view = $('view');
view.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button) return;
  audio.unlock();
  if (mode === 'face') { if (clock > 0.25) nextBamboo(); return; }
  if (mode === 'cut') { // 2回目からは、くるりを飛ばせる
    if (seen && clock > TIME.beat + TIME.fall) clock = Math.max(clock, TIME.beat + TIME.fall + TIME.turn);
    return;
  }
  if (mode !== 'ready') return;
  try { view.setPointerCapture(e.pointerId); } catch {}
  from = { x: e.clientX, y: e.clientY }; held = true;
  audio.hush();
});
view.addEventListener('pointermove', (e) => {
  if (!held || !e.isPrimary) return;
  const to = { x: e.clientX, y: e.clientY };
  if (Math.hypot(to.x - from.x, to.y - from.y) < 6) return;
  line.hidden = false; lay(line, from, to);
});
function letGo() { held = false; line.hidden = true; }
view.addEventListener('pointerup', (e) => {
  if (!held || !e.isPrimary) return;
  letGo();
  const to = { x: e.clientX, y: e.clientY };
  const a = stage.toWorld(from.x, from.y), b = stage.toWorld(to.x, to.y);
  if (!crosses(a, b)) { audio.sheath(); audio.breathe(); return; }
  strike(a, b);
  audio.cut();
  knocked = false; hintOn = false;
  lay(flash, from, to, 90);
  flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
  go('cut');
});
view.addEventListener('pointercancel', () => { if (held) { letGo(); audio.breathe(); } });

/* ---- ボタン ---- */
$('start').onclick = () => { audio.unlock(); hintOn = true; nextBamboo(); };
$('next').onclick = nextBamboo;
$('home').onclick = () => { letGo(); audio.breathe(); showTitle(); };
$('howOpen').onclick = () => { $('how').hidden = false; $('how').scrollTop = 0; $('howClose').focus({ preventScroll: true }); };
const closeHow = () => { $('how').hidden = true; if (pc) $('howOpen').focus(); };
$('howClose').onclick = closeHow;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('how').hidden) closeHow(); });
const paintMute = () => { $('mute').classList.toggle('off', audio.isMuted()); $('mute').setAttribute('aria-pressed', String(audio.isMuted())); };
$('mute').onclick = () => { audio.unlock(); audio.setMuted(!audio.isMuted()); paintMute(); };
paintMute();

// 共有する絵。いま見えている顔を、題名を添えて切り出す
function picture() {
  stage.render();
  const w = 900, h = 1125, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = w; c.height = h;
  const W = view.width, H = view.height, sw = Math.min(W, H * 0.8), sh = sw * h / w;
  g.drawImage(view, (W - sw) / 2, Math.min(H - sh, Math.max(0, H * 0.425 - sh * 0.45)), sw, sh, 0, 0, w, h);
  g.fillStyle = 'rgba(20,40,22,.82)'; g.fillRect(0, h - 104, w, 104);
  g.fillStyle = '#fffbe9'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = document.documentElement.dir;
  g.font = '700 46px system-ui, "Hiragino Sans", "Noto Sans", sans-serif';
  g.fillText(t('name'), w / 2, h - 52, w - 60);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
}
$('share').onclick = async () => {
  const text = `${t(face === 'smile' || face === 'smirk' ? 'postSmile' : 'post')} #techgym`;
  let files;
  try { files = [new File([await picture()], 'takekiri.jpg', { type: 'image/jpeg' })]; } catch {}
  if (files && navigator.canShare?.({ files })) {
    try { await navigator.share({ text: `${text} ${GAME_URL}`, files }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  if (navigator.share) {
    try { await navigator.share({ text, url: GAME_URL }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(`${text} ${GAME_URL}`); } catch { prompt('', `${text} ${GAME_URL}`); return; }
  $('share').textContent = t('copied');
  await wait(1800);
  $('share').textContent = t('share');
};

/* ---- 毎コマ ---- */
let last = 0, slow = 0, frames = 0, skip = false;
function frame(now) {
  requestAnimationFrame(frame);
  if (!$('how').hidden) { last = now; return; } // 遊び方を開いている間は描かない
  const busy = held || mode === 'sink' || mode === 'rise' || mode === 'cut' || (mode === 'face' && clock < 2);
  // 待っている間はスマホでは半分の回数だけ描く（電池と熱のため）
  if (!busy && !pc && (skip = !skip)) return;
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw || 0);
  last = now;
  step(dt);
  if (!held) stage.leaves(dt);
  stage.render();
  // 動いているときに遅れが続いたら、細かさを落とす
  if (busy && raw < 0.3) { slow += raw; if (++frames === 40) { if (slow / frames > 0.022) stage.lighter(); slow = frames = 0; } }
}
addEventListener('resize', () => { stage.resize(); if (mode === 'title') stage.aim(1, 1.22); else if (mode === 'face') stage.aim(1); else if (mode === 'ready' || mode === 'rise') stage.aim(0); });
view.addEventListener('webglcontextlost', (e) => e.preventDefault());

showTitle();
stage.warm();
requestAnimationFrame(frame);
await audio.prepare().catch(() => {});
loaded = true;
$('start').disabled = false;
paintText();
audio.breathe();
if (new URLSearchParams(location.search).has('debug')) window.game = { state: () => ({ mode, face, bamboo, clock }), stage };
