import { makeBamboo, cutPlane, crosses, mouths, faceOf, smileOf, luckOf, slope } from './bamboo.js';
import { createStage } from './scene.js';
import { TIME, REDO } from './config.js';
import { STAGES, swayAt } from './stages.js';
import { GUESTS, PORTRAITS, HAPPY, pleased, missed } from './guests.js';
import { dayOf, dateOf, cardOf, bambooOf, recordOf, keep, finish } from './daily.js';
import { createPace } from './pace.js';
import * as audio from './audio.js';
import * as ads from './ads.js';
import './build-info.js';
import { t, LANGS, getLang, setLang, detectLang } from './i18n.js';

const GAME_URL = 'https://techgymjp.github.io/takekiri/';
const $ = (id) => document.getElementById(id);
const pc = !ads.native && matchMedia('(hover: hover) and (pointer: fine)').matches;
document.body.classList.toggle('pc', pc);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

setLang(detectLang());
$('lang').innerHTML = LANGS.map((l) => `<option value="${l.id}">${l.label}</option>`).join('');
$('lang').onchange = (e) => { setLang(e.target.value); try { localStorage.setItem('takekiri.lang', getLang()); } catch {} paintText(); };
$('stage').innerHTML = STAGES.map((_, i) => `<option value="${i}"></option>`).join('');
let loaded = false, part = 0;
function paintText() {
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of document.querySelectorAll('[data-label]')) el.setAttribute('aria-label', t(el.dataset.label));
  $('start').textContent = loaded ? t('start') : `${t('loading')} ${Math.round(part * 100)}%`;
  $('lang').value = getLang();
  STAGES.forEach((s, i) => { $('stage').options[i].textContent = t(s.id); });
  paintResult();
  document.title = t('name');
  $('privacy').href = `https://techgym.jp/privacy-policy${getLang() === 'ja' ? '' : '-en'}/`;
}

const pace = createPace();
let stage;
try { stage = createStage($('view'), !pc, pace.level); } catch (e) { // 3Dの使えない端末
  $('start').hidden = $('daily').hidden = $('stage').hidden = true; $('sorry').hidden = false;
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  $('lang').value = getLang(); $('howOpen').onclick = () => { $('how').hidden = false; }; $('howClose').onclick = () => { $('how').hidden = true; };
  $('lang').onchange = (ev) => { try { localStorage.setItem('takekiri.lang', ev.target.value); } catch {} location.reload(); };
  window.booted = true;
  throw e;
}

/* ---- ステージ ---- */
let place = 0, own = { place: 0, guest: 0 }; // own は「はじめる」の進み具合。今日の三本では動かさない
try { place = Math.min(STAGES.length - 1, Math.max(0, +localStorage.getItem('takekiri.stage') | 0)); } catch {}
function setPlace(i, mine = true) {
  place = i % STAGES.length;
  if (mine) { own.place = place; $('stage').value = place; try { localStorage.setItem('takekiri.stage', place); } catch {} }
  stage.setStage(STAGES[place]); audio.setStage(STAGES[place].id);
}
$('stage').onchange = (e) => setPlace(+e.target.value);

/* ---- 客 ---- */
let guest = 0, order = 0;
try { guest = Math.max(0, +localStorage.getItem('takekiri.guest') | 0) % GUESTS.length; } catch {}
const portraits = Object.fromEntries(Object.entries(PORTRAITS).map(([id, src]) => { const im = new Image(); im.src = src; im.decode?.().catch(() => {}); return [id, im]; }));
function setGuest(i, mine = true) {
  guest = i % GUESTS.length;
  if (!mine) return;
  own.guest = guest;
  try { localStorage.setItem('takekiri.guest', guest); } catch {}
}
own.guest = guest;
const who = () => GUESTS[guest].id;
const words = () => t(`${who()}.${order >= HAPPY ? 'good' : 'so'}`);

/* ---- 今日の三本 ---- */
let daily = null; // 遊んでいる間だけ、その日の記録が入る
const dayText = (n) => new Intl.DateTimeFormat(`${getLang()}-u-nu-latn`, { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(dateOf(n));
const paintDaily = () => $('daily').classList.toggle('did', recordOf(dayOf()).done);
function beginDaily() {
  daily = recordOf(dayOf()); cuts = daily.cuts.slice();
  const card = cardOf(daily.n); setPlace(card.stage, false); setGuest(card.guest, false);
  stage.readyHouse(who()); audio.breathe();
  if (!daily.done) { go('sink'); return; }
  stage.clear(); rebuild(); stage.prepareGather(); stage.house(who()); stage.gather(1);
  order = daily.order; luck = daily.luck; go('done');
}
// 記録にある切り口から、斬り終えた竹をもう一度立てる
function rebuild() {
  cuts.forEach((c, i) => {
    bamboo = bambooOf(daily.n, i); stage.plant(bamboo, i); stage.raise(0);
    const m = mouths(bamboo, c.p); face = c.face;
    stage.slice(c.p, m.map((x) => x.node)); stage.pose(9); stage.turn(1);
    if (i < 2) stage.stow(i, 1);
  });
}
function leaveDaily() { if (!daily) return; daily = null; setPlace(own.place); setGuest(own.guest); }

/* ---- 進み方。title → rise → ready → cut → face →（stow → rise … を3本ぶん）→ gather → deliver → done ---- */
let mode = 'title', clock = 0, bamboo, face, cuts = [], luck = 0, knocked = false, taps = 0, seen = 0, hintOn = true, from = null, held = false, swayClock = 0, swayFrom = 0, swing = 0;
const swayOf = () => Math.max(STAGES[place].sway || 0, bamboo?.sway || 0), swaying = () => swayOf() > 0;
let lean = 0, moved = false, redone = 0, paused = false, busy = false; // busy は広告を出している間

function go(next) {
  mode = next; clock = 0;
  document.body.dataset.mode = next;
  $('title').hidden = next !== 'title'; if (next === 'title') paintDaily();
  $('result').hidden = next !== 'face' && next !== 'done';
  $('home').hidden = next === 'title';
  $('count').hidden = !['rise', 'ready', 'cut', 'face', 'stow'].includes(next);
  $('order').hidden = !['rise', 'ready'].includes(next);
  const still = swaying() && (cuts.length === 0 || bamboo.kind === 'windy');
  $('hint').textContent = t(still && !hintOn ? 'hintStill' : 'hint');
  $('hint').hidden = !((hintOn || still) && next === 'ready');
  paintResult(); paintBanner();
}
// 広告の帯は、題名（遊び方）・一時停止・門松の結果だけ。竹を斬る間は出さない
const paintBanner = () => ads.setBanner(mode === 'title' || mode === 'done' || paused);
function paintResult() {
  const done = mode === 'done';
  $('result').classList.toggle('done', done);
  $('redid').hidden = !(done && redone); $('redo').hidden = true;
  $('luck').hidden = $('again').hidden = $('says').hidden = !done;
  $('orderText').textContent = t(`${who()}.order`); $('orderFace').src = $('saysFace').src = PORTRAITS[who()];
  $('saysText').textContent = words();
  const day = done && !!daily;
  $('result').classList.toggle('daily', day); $('today').hidden = !day;
  $('share').classList.toggle('main', day); $('next').classList.toggle('main', !day);
  if (day) {
    const next = cardOf(daily.n + 1);
    $('again').hidden = true;
    $('dayName').textContent = `${dayText(daily.n)}${daily.streak > 1 ? ` · ${t('streak', { n: daily.streak })}` : ''}`;
    $('dayNext').textContent = `${t('tomorrow')} · ${t(STAGES[next.stage].id)}`; $('dayFace').src = PORTRAITS[GUESTS[next.guest].id];
  }
  $('next').textContent = t(day ? 'home' : done ? 'nextStage' : cuts.length >= 3 ? 'finish' : 'next');
  $('luckNum').textContent = luck;
  $('count').textContent = `${Math.min(3, cuts.length + (mode === 'face' || mode === 'stow' || mode === 'cut' ? 0 : 1))} / 3`;
}
function strike(a, b) {
  const p = cutPlane(stage.eye(), a, b), m = mouths(bamboo, p);
  face = faceOf(bamboo, p);
  stage.slice(p, m.map((x) => x.node));
  return { p, smile: smileOf(bamboo, p), height: stage.height(), face, deg: Math.atan(slope(p)) * 180 / Math.PI, at: m.length ? Math.max(...m.map((x) => x.at)) : null };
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
function begin() { cuts = []; redone = 0; stage.readyHouse(who()); audio.breathe(); go('sink'); }
function rise() {
  bamboo = daily ? bambooOf(daily.n, cuts.length) : makeBamboo(GUESTS[guest].kinds[cuts.length]); lean = bamboo.lean;
  swayFrom = swayClock;
  stand();
}
function stand() { stage.plant(bamboo, cuts.length); stage.aim(0); stage.raise(-16); go('rise'); }

/* ---- 広告を見て、いまの1本を斬り直す（アプリだけ）。同じ竹がもう一度立つ。今日の三本は全員が1回だけなので、使えない ---- */
const canRedo = () => mode === 'face' && !daily && redone < REDO.limit && clock > REDO.wait && clock < REDO.wait + REDO.show && missed(who(), cuts) && ads.rewardReady();
async function redo() {
  if (busy || !canRedo()) return;
  busy = true;
  const seen = await ads.showRewarded().finally(() => { busy = false; });
  if (!seen) { clock = REDO.wait + REDO.show; return; } // 最後まで見なければ、そのまま先へ
  redone++; cuts.pop(); lean = bamboo.lean; swayClock = swayFrom;
  audio.breathe(); stand();
}

/* ---- 一時停止（アプリだけ。戻るボタンか、別のアプリへ移ったとき） ---- */
function pause() {
  if (paused || mode === 'title' || mode === 'done') return;
  if (held) { letGo(); audio.breathe(); }
  paused = true; $('pause').hidden = false; paintBanner();
}
function unpause() { paused = false; $('pause').hidden = true; paintBanner(); }
// 全画面の広告を出してから進む。Web版ではすぐ進む
async function afterAd(next) {
  if (busy) return;
  if (ads.native) { busy = true; await ads.showInterstitial().catch(() => {}); busy = false; }
  next();
}
// 顔や門松を見たあと、先へ進む
function forward() {
  if (busy) return;
  if (mode === 'done') { afterAd(daily ? goHome : () => { setPlace(place + 1); setGuest(guest + 1); begin(); }); return; }
  audio.breathe();
  if (cuts.length < 3) go('stow');
  else assemble();
}

function assemble() { stage.prepareGather(); taps = 0; go('gather'); }

function step(dt) {
  clock += dt;
  if (swaying() && (mode === 'rise' || mode === 'ready')) { swayClock += dt; swing = swayAt(swayClock); }
  else if (mode === 'cut' && clock > TIME.beat) { swing *= Math.exp(-dt * 7); lean *= Math.exp(-dt * 5); }
  else if (mode !== 'cut') { swing = 0; if (mode !== 'rise' && mode !== 'ready') lean = 0; }
  stage.sway(lean + swing * swayOf());

  if (mode === 'sink') {
    const k = Math.min(1, clock / TIME.sink);
    if (k < 1) stage.raise(-16 * k * k); else { stage.clear(); if (daily) rebuild(); if (cuts.length === 3) assemble(); else rise(); }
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
  } else if (mode === 'face') {
    if (clock < 2) stage.pose(TIME.beat + TIME.fall + TIME.turn + clock);
    $('redo').hidden = !canRedo();
  }
  else if (mode === 'stow') {
    const k = Math.min(1, clock / TIME.stow);
    stage.pose(9); stage.stow(cuts.length - 1, k); stage.aim(1 - k * k * (3 - 2 * k));
    if (k === 1) rise();
  } else if (mode === 'gather') {
    const k = Math.min(1, clock / TIME.gather);
    stage.pose(9); stage.gather(k);
    if (taps < 2 && k > 0.5 + taps * 0.08) audio.tap(1.25 + taps++ * 0.2);
    if (k === 1) { order = pleased(who(), cuts); luck = luckOf(order, cuts); if (daily) keep(daily = finish(daily, order, luck)); audio.tap(0.85); moved = false; go('deliver'); }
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
  if (!e.isPrimary || e.button || paused || busy) return;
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
  if (daily) keep(daily = { ...daily, cuts: cuts.slice() }); // 顔を見る前に残す。やり直しはない
  audio.cut();
  knocked = false; hintOn = false;
  lay(flash, from, to, 90);
  flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
  go('cut');
});
view.addEventListener('pointercancel', () => { if (held) { letGo(); audio.breathe(); } });

/* ---- ボタン ---- */
$('start').onclick = () => { audio.unlock(); afterAd(() => { hintOn = true; swayClock = 0; begin(); }); };
$('daily').onclick = () => { audio.unlock(); afterAd(() => { hintOn = true; swayClock = 0; redone = 0; beginDaily(); }); };
$('next').onclick = forward;
$('again').onclick = () => afterAd(begin);
$('redo').onclick = redo;
function goHome() { letGo(); unpause(); $('veil').style.opacity = 0; audio.breathe(); leaveDaily(); showTitle(); }
$('home').onclick = $('pauseHome').onclick = () => afterAd(goHome);
$('resume').onclick = () => afterAd(unpause);
document.addEventListener('visibilitychange', () => {
  audio.sleep(document.hidden || ads.isShowing());
  if (ads.native && document.hidden && !busy && mode !== 'face') pause();
  if (!document.hidden && mode === 'title') paintDaily();
}); // 日付が変わっていたら、また遊べる
$('howOpen').onclick = () => { $('adSet').hidden = !ads.needsPrivacyOptions(); $('how').hidden = false; $('how').scrollTop = 0; $('howClose').focus({ preventScroll: true }); };
const closeHow = () => afterAd(() => { $('how').hidden = true; if (pc) $('howOpen').focus(); });
$('adSet').onclick = ads.showPrivacyOptions;
$('howClose').onclick = closeHow;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('how').hidden) closeHow(); });
const paintMute = () => { $('mute').classList.toggle('off', audio.isMuted()); $('mute').setAttribute('aria-pressed', String(audio.isMuted())); };
$('mute').onclick = () => { audio.unlock(); audio.setMuted(!audio.isMuted()); paintMute(); };
paintMute();
if (ads.native) {
  $('appInfo').hidden = false; $('version').textContent = window.APP_VERSION;
  ads.plugins.App?.addListener('backButton', () => { // Androidの戻るボタン
    if (busy) return;
    if (!$('how').hidden) closeHow();
    else if (paused) afterAd(unpause);
    else if (mode === 'title' || mode === 'done') ads.plugins.App.exitApp();
    else pause();
  });
}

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
    g.font = `700 32px ${font}`; g.fillText(daily ? `${t('daily')} ${dayText(daily.n)}` : t('name'), x, h - 44, 380);
    g.fillStyle = '#c8321f'; g.font = `900 46px ${font}`; g.textAlign = rtl ? 'left' : 'right'; g.fillText(`${t('luck')} ${luck}`, x + side * (w - 256), h - 46, 260);
  }
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
}
// 今日の三本は、日付と3つの顔を並べて見せ合う
const MARK = { smile: '😄', smirk: '😏', calm: '😌', blank: '😮', double: '🤪' };
const dailyText = () => `${t('daily')} ${dayText(daily.n)} ${cuts.map((c) => MARK[c.face]).join('')} ${t('luck')} ${luck} ${quote(words())}`;
// アプリでは、Androidの共有メニューを出す。絵はいったん端末の一時置き場に書く
async function shareApp(text, file) {
  const { Share, Filesystem } = ads.plugins;
  let files;
  try {
    const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(file); });
    files = [(await Filesystem.writeFile({ path: 'takekiri.jpg', data, directory: 'CACHE' })).uri];
  } catch {}
  try { await Share.share({ text, files }); } catch (e) { if (files && !/cancel/i.test(e?.message)) Share.share({ text }).catch(() => {}); }
}
$('share').onclick = async () => {
  const text = `${mode === 'done' && daily ? dailyText() : mode === 'done' ? `${quote(words())} ${cuts.some((c) => c.face !== 'calm' && c.face !== 'blank') ? t('postDone', { n: luck }) : `${t('name')} ${t('luck')} ${luck}`}` : t(face === 'smile' || face === 'smirk' ? 'postSmile' : 'post')}${mode === 'done' && redone ? ` (${t('redid')})` : ''} #techgym`;
  let files;
  try { files = [new File([await picture()], 'takekiri.jpg', { type: 'image/jpeg' })]; } catch {}
  if (ads.plugins.Share) { shareApp(`${text} ${GAME_URL}`, files?.[0]); return; }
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
let last = 0, skip = false, lost = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (lost || !$('how').hidden) { last = now; return; } // 遊び方を開いている間は描かない
  const active = held || mode === 'sink' || mode === 'rise' || mode === 'cut' || mode === 'stow' || mode === 'gather' || mode === 'deliver' || ((mode === 'face' || mode === 'done') && clock < 2) || (swaying() && mode === 'ready');
  // 待っている間はスマホでは半分の回数だけ描く（電池と熱のため）
  if (!active && !pc && (skip = !skip)) return;
  const raw = (now - last) / 1000, dt = Math.min(0.1, raw || 0);
  last = now;
  if (!paused && !busy) step(dt);
  if (!held) stage.leaves(dt);
  stage.render();
  if (active && !paused && !busy) { const to = pace.note(raw); if (to !== null) stage.setLevel(to); }
}
addEventListener('resize', () => { stage.resize(); if (mode === 'title') stage.aim(1, 1.22); else if (mode === 'face') stage.aim(1); else if (mode === 'ready' || mode === 'rise') stage.aim(0); else if (mode === 'done' || mode === 'deliver') stage.gather(1); });
// 描く仕組みを端末に取り上げられたら、止めて待つ。戻らなければ開き直す（今日の三本は続きから始まる）
view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = setTimeout(() => location.reload(), 6000); });
view.addEventListener('webglcontextrestored', () => { clearTimeout(lost); lost = 0; stage.revive(); });

setPlace(place);
showTitle();
paintText();
stage.warm();
requestAnimationFrame(frame);
window.booted = true;
await audio.prepare((k) => { part = k; $('start').textContent = `${t('loading')} ${Math.round(k * 100)}%`; }).catch(() => {});
loaded = true;
$('start').disabled = $('daily').disabled = false;
paintText();
audio.breathe();
$('result').insertAdjacentHTML('beforeend', `<a id="android" href="https://play.google.com/store/apps/details?id=jp.techgym.takekiri" target="_blank" rel="noopener" data-t="android">${t('android')}</a>`); // @web-only アプリの中では出さない
if (new URLSearchParams(location.search).has('debug')) window.game = { pace, step, setPlace, setGuest, state: () => ({ daily, place, guest: who(), order, lean, mode, face, bamboo, clock, cuts, luck, swing }), stage }; // @web-only 動作確認用
