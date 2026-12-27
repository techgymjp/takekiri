import { makeBamboo, cutPlane, crosses, mouths, faceOf, smileOf, luckOf, slope } from './bamboo.js';
import { createStage } from './scene.js';
import { TIME } from './config.js';
import { STAGES, swayAt } from './stages.js';
import { GUESTS, PORTRAITS, HAPPY, pleased } from './guests.js';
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
$('stage').innerHTML = STAGES.map((_, i) => `<option value="${i}"></option>`).join('');
let loaded = false;
function paintText() {
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-label]')) el.setAttribute('aria-label', t(el.dataset.label));
  $('start').textContent = t(loaded ? 'start' : 'loading');
  $('lang').value = getLang();
  STAGES.forEach((s, i) => { $('stage').options[i].textContent = t(s.id); });
  paintResult();
  document.title = t('name');
}

const stage = createStage($('view'), !pc);

/* ---- ステージ ---- */
let place = 0;
try { place = Math.min(STAGES.length - 1, Math.max(0, +localStorage.getItem('takekiri.stage') | 0)); } catch {}
function setPlace(i) {
  place = i % STAGES.length;
  $('stage').value = place;
  try { localStorage.setItem('takekiri.stage', place); } catch {}
  stage.setStage(STAGES[place]); audio.setStage(STAGES[place].id);
}
$('stage').onchange = (e) => setPlace(+e.target.value);

/* ---- 客 ---- */
let guest = 0, order = 0;
try { guest = Math.max(0, +localStorage.getItem('takekiri.guest') | 0) % GUESTS.length; } catch {}
const portraits = Object.fromEntries(Object.entries(PORTRAITS).map(([id, src]) => { const im = new Image(); im.src = src; im.decode?.().catch(() => {}); return [id, im]; }));
function setGuest(i) {
  guest = i % GUESTS.length;
  try { localStorage.setItem('takekiri.guest', guest); } catch {}
}
const who = () => GUESTS[guest].id;
const words = () => t(`${who()}.${order >= HAPPY ? 'good' : 'so'}`);

/* ---- 進み方。title → rise → ready → cut → face →（stow → rise … を3本ぶん）→ gather → deliver → done ---- */
let mode = 'title', clock = 0, bamboo, face, cuts = [], luck = 0, knocked = false, taps = 0, seen = 0, hintOn = true, from = null, held = false, swayClock = 0, swing = 0;
const swayOf = () => Math.max(STAGES[place].sway || 0, bamboo?.sway || 0), swaying = () => swayOf() > 0;
let lean = 0, moved = false;

function go(next) {
  mode = next; clock = 0;
  document.body.dataset.mode = next;
  $('title').hidden = next !== 'title';
  $('result').hidden = next !== 'face' && next !== 'done';
  $('home').hidden = next === 'title';
  $('count').hidden = !['rise', 'ready', 'cut', 'face', 'stow'].includes(next);
  $('order').hidden = !['rise', 'ready'].includes(next);
  const still = swaying() && (cuts.length === 0 || bamboo.kind === 'windy');
  $('hint').textContent = t(still && !hintOn ? 'hintStill' : 'hint');
  $('hint').hidden = !((hintOn || still) && next === 'ready');
  paintResult();
}
function paintResult() {
  const done = mode === 'done';
  $('result').classList.toggle('done', done);
  $('luck').hidden = $('again').hidden = $('says').hidden = !done;
  $('orderText').textContent = t(`${who()}.order`); $('orderFace').src = $('saysFace').src = PORTRAITS[who()];
  $('saysText').textContent = words();
  $('next').textContent = t(done ? 'nextStage' : cuts.length >= 3 ? 'finish' : 'next');
  $('luckNum').textContent = luck;
  $('count').textContent = `${Math.min(3, cuts.length + (mode === 'face' || mode === 'stow' || mode === 'cut' ? 0 : 1))} / 3`;
}
function strike(a, b) {
  const p = cutPlane(stage.eye(), a, b), m = mouths(bamboo, p);
  face = faceOf(bamboo, p);
  stage.slice(p, m.map((x) => x.node));
  return { smile: smileOf(bamboo, p), height: stage.height(), face, deg: Math.atan(slope(p)) * 180 / Math.PI, at: m.length ? Math.max(...m.map((x) => x.at)) : null };
}
function showTitle() {
  // 題名の後ろで、笑った竹を1本見せる
  stage.clear(); stage.raise(0); stage.aim(0); cuts = [];
  bamboo = { nodes: [{ y: -3, tx: 0, tz: 0.1 }, { y: 0.9, tx: 0, tz: 0.12 }, { y: 5, tx: 0, tz: 0 }] };
  stage.plant(bamboo);
  strike({ x: -1.5, y: -0.55, z: 0 }, { x: 1.5, y: 2.45, z: 0 });
  stage.pose(9); stage.turn(1); stage.aim(1, 1.22);
  go('title');
}
function begin() { cuts = []; stage.readyHouse(who()); audio.breathe(); go('sink'); }
function rise() {
  bamboo = makeBamboo(GUESTS[guest].kinds[cuts.length]); lean = bamboo.lean;
  stage.plant(bamboo, cuts.length); stage.aim(0); stage.raise(-16);
  go('rise');
}
// 顔や門松を見たあと、先へ進む
function forward() {
  audio.breathe();
  if (mode === 'done') { setPlace(place + 1); setGuest(guest + 1); begin(); }
  else if (cuts.length < 3) go('stow');
  else { stage.prepareGather(); taps = 0; go('gather'); }
}

function step(dt) {
  clock += dt;
  if (swaying() && (mode === 'rise' || mode === 'ready')) { swayClock += dt; swing = swayAt(swayClock); }
  else if (mode === 'cut' && clock > TIME.beat) { swing *= Math.exp(-dt * 7); lean *= Math.exp(-dt * 5); }
  else if (mode !== 'cut') { swing = 0; if (mode !== 'rise' && mode !== 'ready') lean = 0; }
  stage.sway(lean + swing * swayOf());

  if (mode === 'sink') {
    const k = Math.min(1, clock / TIME.sink);
    if (k < 1) stage.raise(-16 * k * k); else { stage.clear(); rise(); }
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
  else if (mode === 'stow') {
    const k = Math.min(1, clock / TIME.stow);
    stage.pose(9); stage.stow(cuts.length - 1, k); stage.aim(1 - k * k * (3 - 2 * k));
    if (k === 1) rise();
  } else if (mode === 'gather') {
    const k = Math.min(1, clock / TIME.gather);
    stage.pose(9); stage.gather(k);
    if (taps < 2 && k > 0.5 + taps * 0.08) audio.tap(1.25 + taps++ * 0.2);
    if (k === 1) { order = pleased(who(), cuts); luck = luckOf(order, cuts); audio.tap(0.85); moved = false; go('deliver'); }
  } else if (mode === 'deliver') { // 霞の向こうで、客の玄関へ場面が変わる
    const k = Math.min(1, Math.max(0, clock - 0.35) / TIME.deliver);
    $('veil').style.opacity = Math.min(1, Math.sin(Math.PI * k) * 1.4);
    if (k >= 0.5 && !moved) { moved = true; stage.house(who()); stage.gather(1); }
    if (k === 1) { $('veil').style.opacity = 0; go('done'); }
  } else if (mode === 'done' && clock - dt < 0.9) $('luckNum').textContent = Math.round(luck * Math.min(1, clock / 0.8) ** 0.6); // 福の数が上がっていく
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
  if (mode === 'face') { if (clock > 0.25) forward(); return; }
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
  cuts.push(strike(a, b));
  audio.cut();
  knocked = false; hintOn = false;
  lay(flash, from, to, 90);
  flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
  go('cut');
});
view.addEventListener('pointercancel', () => { if (held) { letGo(); audio.breathe(); } });

/* ---- ボタン ---- */
$('start').onclick = () => { audio.unlock(); hintOn = true; swayClock = 0; begin(); };
$('next').onclick = forward;
$('again').onclick = begin;
$('home').onclick = () => { letGo(); $('veil').style.opacity = 0; audio.breathe(); showTitle(); };
$('howOpen').onclick = () => { $('how').hidden = false; $('how').scrollTop = 0; $('howClose').focus({ preventScroll: true }); };
const closeHow = () => { $('how').hidden = true; if (pc) $('howOpen').focus(); };
$('howClose').onclick = closeHow;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('how').hidden) closeHow(); });
const paintMute = () => { $('mute').classList.toggle('off', audio.isMuted()); $('mute').setAttribute('aria-pressed', String(audio.isMuted())); };
$('mute').onclick = () => { audio.unlock(); audio.setMuted(!audio.isMuted()); paintMute(); };
paintMute();

const quote = (s) => (getLang() === 'ja' || getLang() === 'zh-Hant' ? `「${s}」` : `“${s}”`);
// 幅に合わせて折り返す
function fold(g, text, width) {
  const parts = window.Intl?.Segmenter ? [...new Intl.Segmenter(getLang(), { granularity: 'word' }).segment(text)].map((x) => x.segment) : text.split(/(?<= )/);
  const out = [''];
  for (const p of parts) {
    const now = out[out.length - 1];
    if (now && !/^[\s、。！？!?,.…」”]+$/.test(p) && g.measureText(now + p).width > width) out.push(p.trimStart()); else out[out.length - 1] = now + p;
  }
  // 句点で切れるなら、そこで2行に分ける
  const cut = text.search(/[。!！?？.](?=.)/) + 1;
  if (out.length === 2 && cut) { const two = [text.slice(0, cut), text.slice(cut).trim()]; if (two.every((x) => g.measureText(x).width <= width)) return two; }
  return out;
}

// 共有する絵。いま見えている顔を、題名を添えて切り出す
function picture() {
  const w = 900, h = 1125, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = w; c.height = h;
  stage.sharp(() => {
    const W = view.width, H = view.height, sw = Math.min(W, H * 0.8), sh = sw * h / w;
    g.drawImage(view, (W - sw) / 2, Math.min(H - sh, Math.max(0, H * (mode === 'done' ? 0.4 : 0.425) - sh * (mode === 'done' ? 0.46 : 0.45))), sw, sh, 0, 0, w, h);
  });
  const rtl = document.documentElement.dir === 'rtl', done = mode === 'done', bar = done ? 214 : 104, font = 'system-ui, "Hiragino Sans", "Noto Sans", sans-serif';
  g.fillStyle = done ? 'rgba(255,251,233,.95)' : 'rgba(20,40,22,.82)'; g.fillRect(0, h - bar, w, bar);
  g.textBaseline = 'middle'; g.direction = document.documentElement.dir;
  if (!done) {
    g.fillStyle = '#fffbe9'; g.textAlign = 'center'; g.font = `700 46px ${font}`;
    g.fillText(t('name'), w / 2, h - 52, w - 60);
  } else { // 客の顔と、ひとこと
    const x = rtl ? w - 216 : 220, side = rtl ? -1 : 1;
    try { g.drawImage(portraits[who()], rtl ? w - 186 : 30, h - bar + 29, 156, 156); } catch {}
    g.textAlign = rtl ? 'right' : 'left'; g.fillStyle = '#1d3320';
    let px = 42, lines;
    do { g.font = `800 ${px}px ${font}`; lines = fold(g, words(), w - 250); px -= 2; } while (lines.length > 2 && px > 24);
    lines.forEach((l, i) => g.fillText(l, x, h - bar + (lines.length > 1 ? 48 + i * 52 : 72)));
    g.font = `700 32px ${font}`; g.fillText(t('name'), x, h - 44, 380);
    g.fillStyle = '#c8321f'; g.font = `900 46px ${font}`; g.textAlign = rtl ? 'left' : 'right'; g.fillText(`${t('luck')} ${luck}`, x + side * (w - 256), h - 46, 260);
  }
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
}
$('share').onclick = async () => {
  const text = `${mode === 'done' ? `${quote(words())} ${cuts.some((c) => c.face !== 'calm' && c.face !== 'blank') ? t('postDone', { n: luck }) : `${t('name')} ${t('luck')} ${luck}`}` : t(face === 'smile' || face === 'smirk' ? 'postSmile' : 'post')} #techgym`;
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
  const busy = held || mode === 'sink' || mode === 'rise' || mode === 'cut' || mode === 'stow' || mode === 'gather' || mode === 'deliver' || ((mode === 'face' || mode === 'done') && clock < 2) || (swaying() && mode === 'ready');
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
addEventListener('resize', () => { stage.resize(); if (mode === 'title') stage.aim(1, 1.22); else if (mode === 'face') stage.aim(1); else if (mode === 'ready' || mode === 'rise') stage.aim(0); else if (mode === 'done' || mode === 'deliver') stage.gather(1); });
view.addEventListener('webglcontextlost', (e) => e.preventDefault());

setPlace(place);
showTitle();
paintText();
stage.warm();
requestAnimationFrame(frame);
await audio.prepare().catch(() => {});
loaded = true;
$('start').disabled = false;
paintText();
audio.breathe();
if (new URLSearchParams(location.search).has('debug')) window.game = { step, setPlace, setGuest, state: () => ({ guest: who(), order, lean, mode, face, bamboo, clock, cuts, luck, swing }), stage };
