// Web 版とアプリ（Android）に使うファイルを www/ にまとめる。アプリ用は --app を付ける
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'www');
const app = process.argv.includes('--app');
fs.rmSync(out, { recursive: true, force: true });
for (const item of ['index.html', 'css', 'js', 'vendor', 'icon.svg', ...(app ? [] : ['og.jpg'])]) {
  fs.cpSync(path.join(root, item), path.join(out, item), { recursive: true });
}
// Google Play 用のビルドでは本番の広告を使う
const mode = process.env.ADMOB_MODE === 'production' ? 'production' : 'test';
fs.writeFileSync(path.join(out, 'js', 'ads-config.js'), `// ビルド時に生成\nwindow.AD_MODE = '${mode}';\n`);
const { version: number } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = process.env.VERSION_CODE ? `v${process.env.VERSION_NAME || number} (build ${process.env.VERSION_CODE})` : 'dev';
fs.writeFileSync(path.join(out, 'js', 'build-info.js'), `// ビルド時に生成\nwindow.APP_VERSION = '${version}';\n`);
// アプリには、Web 版だけのもの（動作確認用の窓口、SNS 用の情報）を入れない
if (app) {
  const strip = (file, marker) => {
    const f = path.join(out, file), lines = fs.readFileSync(f, 'utf8').split('\n'), kept = lines.filter((l) => !l.includes(marker));
    if (kept.length === lines.length) throw new Error(`${marker} not found in ${file}`);
    fs.writeFileSync(f, kept.join('\n'));
  };
  strip('js/main.js', '@web-only');
  strip('index.html', 'property="og:');
  strip('index.html', 'name="twitter:');
}
console.log(`built web assets into www/ (${app ? 'app' : 'web'}, ads: ${mode}, version: ${version})`);
