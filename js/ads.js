// Google AdMob 広告。Android アプリのときだけ動き、Web 版では何もしない。
import './ads-config.js';
import * as sound from './audio.js';

const UNITS = {
  // Google 公式のテスト用広告ユニット
  test: {
    banner: 'ca-app-pub-3940256099942544/9214589741',
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
  },
  // 本番。空の種類は出さない。ID を入れるときは strings.xml の admob_app_id も差し替える
  production: { banner: 'ca-app-pub-6411535997477460/6032536084', interstitial: 'ca-app-pub-6411535997477460/9037497047', rewarded: 'ca-app-pub-6411535997477460/1568557793' },
};
const RETRY_MS = 20000; // 読み込みに失敗したら、少し待って再挑戦する
const cap = window.Capacitor;
export const native = !!cap?.isNativePlatform?.();
export const plugins = native ? cap.Plugins || {} : {};
const AdMob = plugins.AdMob || null;
const testing = window.AD_MODE !== 'production';
const ids = UNITS[testing ? 'test' : 'production'];

let ready = false;           // 初期化と同意確認が済み、広告を頼んでよい状態
let showing = false;
let privacyRequired = false; // 「広告の設定」を出す必要がある地域か（EU など）
const waiters = {};
const slots = {
  inter: { id: ids.interstitial, load: (adId) => AdMob.prepareInterstitial({ adId, isTesting: testing }) },
  reward: { id: ids.rewarded, load: (adId) => AdMob.prepareRewardVideoAd({ adId, isTesting: testing }) },
};

function prepare(kind) {
  const s = slots[kind];
  if (!ready || !s.id || s.loaded || s.pending) return s.pending;
  s.pending = s.load(s.id)
    .then(() => { s.loaded = true; })
    .catch(() => { setTimeout(() => prepare(kind), RETRY_MS); })
    .finally(() => { s.pending = null; });
  return s.pending;
}

function finish(kind, value) {
  const done = waiters[kind];
  if (!done) return;
  waiters[kind] = null;
  showing = false;
  sound.sleep(document.hidden);
  prepare(kind);
  setTimeout(updateBanner, 300); // 次の画面が決まってから。遊び始めに一瞬だけ出るのを防ぐ
  done(value);
}

// 全画面に出す広告を表示し、閉じられるまで待つ
async function open(kind, start) {
  const s = slots[kind];
  if (!ready || showing || !s.id) return false;
  if (!s.loaded) await Promise.race([prepare(kind), new Promise((r) => { setTimeout(r, 1500); })]); // 読み込み中なら少しだけ待つ
  if (!s.loaded || showing) return false;
  showing = true;
  s.loaded = false;
  updateBanner();
  sound.sleep(true);
  return new Promise((resolve) => {
    waiters[kind] = resolve;
    start().catch(() => finish(kind, false));
  });
}
export const showInterstitial = () => open('inter', () => AdMob.showInterstitial());
let rewarded = false;
// 最後まで見たときだけ true
export const showRewarded = () => { rewarded = false; return open('reward', () => AdMob.showRewardVideoAd()); };
export const rewardReady = () => !!(ready && slots.reward.loaded);
export const isShowing = () => showing;
export const needsPrivacyOptions = () => privacyRequired;
export const showPrivacyOptions = () => AdMob?.showPrivacyOptionsForm().catch(() => {});

// ---- バナー。画面の下に出し、その高さだけ画面の中身を上へよける（CSS の --banner-h）
let wanted = false, created = false, visible = false, height = 0;
const space = () => document.documentElement.style.setProperty('--banner-h', `${visible ? height : 0}px`);
function updateBanner() {
  const want = wanted && !showing;
  if (!ready || !ids.banner || want === visible) return;
  visible = want;
  space();
  if (want && !created) {
    created = true;
    AdMob.showBanner({ adId: ids.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: testing })
      .catch(() => { created = visible = false; wanted = false; space(); });
  } else if (want) AdMob.resumeBanner().catch(() => {});
  else AdMob.hideBanner().catch(() => {});
}
export function setBanner(on) { if (on !== wanted) { wanted = on; updateBanner(); } }

async function init() {
  // 準備中に閉じた知らせを取りこぼさないよう、先に受け口を作る
  AdMob.addListener('bannerAdSizeChanged', (i) => { height = i?.height || 0; space(); });
  AdMob.addListener('bannerAdFailedToLoad', () => { height = 0; space(); });
  AdMob.addListener('interstitialAdDismissed', () => finish('inter', true));
  AdMob.addListener('interstitialAdFailedToShow', () => finish('inter', false));
  AdMob.addListener('onRewardedVideoAdReward', () => { rewarded = true; });
  AdMob.addListener('onRewardedVideoAdDismissed', () => finish('reward', rewarded));
  AdMob.addListener('onRewardedVideoAdFailedToShow', () => finish('reward', false));
  try { await AdMob.initialize({ initializeForTesting: testing }); } catch { return; }
  // 同意の確認（必要な地域でだけ画面が出る）。確認そのものに失敗したら、同意のいらない地域とみなす
  try {
    let c = await AdMob.requestConsentInfo();
    if (c.status === 'REQUIRED' && c.isConsentFormAvailable) c = await AdMob.showConsentForm();
    ready = c.canRequestAds !== false;
    privacyRequired = c.privacyOptionsRequirementStatus === 'REQUIRED';
  } catch { ready = true; }
  prepare('inter');
  prepare('reward');
  updateBanner();
}
if (AdMob) init();
