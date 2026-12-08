import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cssPath = path.join(__dirname, '../styles/main.css');
const htmlPath = path.join(__dirname, '../index.html');

function relativeLuminance(hex) {
  const clean = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4]
    .map((idx) => parseInt(clean.slice(idx, idx + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hex1, hex2) {
  const l1 = relativeLuminance(hex1);
  const l2 = relativeLuminance(hex2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function extractCssVar(cssContent, varName) {
  const regex = new RegExp(`${varName}\\s*:\\s*(#[0-9a-fA-F]{6})`);
  const match = regex.exec(cssContent);
  assert.ok(match, `Missing CSS custom property ${varName}`);
  return match[1];
}

test('全4区分のカラー設計がWCAG AA/AAAコントラスト基準（文字4.5:1以上・境界線3.0:1以上）を満たすこと', () => {
  const css = fs.readFileSync(cssPath, 'utf8');
  const paperBg = extractCssVar(css, '--bg-paper');

  for (const tier of ['best', 'good', 'neutral', 'rest']) {
    const bg = extractCssVar(css, `--tier-${tier}-bg`);
    const border = extractCssVar(css, `--tier-${tier}-border`);
    const text = extractCssVar(css, `--tier-${tier}-text`);
    const sub = extractCssVar(css, `--tier-${tier}-sub`);

    const textContrast = contrastRatio(text, bg);
    const subContrast = contrastRatio(sub, bg);
    const borderContrast = contrastRatio(border, paperBg);

    assert.ok(
      textContrast >= 7.0,
      `Tier "${tier}" primary text contrast too low: ${textContrast.toFixed(2)}`
    );
    assert.ok(
      subContrast >= 7.0,
      `Tier "${tier}" subtext contrast too low: ${subContrast.toFixed(2)}`
    );
    assert.ok(
      borderContrast >= 4.5,
      `Tier "${tier}" border contrast against paper too low: ${borderContrast.toFixed(2)}`
    );
  }
});

test('色だけに依存しない多重手がかり（線種・斜線模様・くっきり表示トグル）がHTML/CSSに備わっていること', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const css = fs.readFileSync(cssPath, 'utf8');

  assert.ok(html.includes('id="high-vision-toggle"'), 'Missing high-vision toggle in HTML');
  assert.ok(html.includes('破線'), 'Legend should explain dashed border for neutral');
  assert.ok(html.includes('斜線模様'), 'Legend should explain diagonal hatch for rest');
  assert.ok(css.includes('repeating-linear-gradient'), 'Missing stripe gradient for rest tier');
  assert.ok(css.includes('.map-sector-pill'), 'Missing on-map sector pill styles');
});

test('脱AI-slop統一エディトリアル規範（装飾絵文字ゼロ・999pxピルゼロ・box-shadowカード積層ゼロ・基本文字AAA準拠）', () => {
  const css = fs.readFileSync(cssPath, 'utf8');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '../src/ui/app.js'), 'utf8');

  assert.doesNotMatch(css, /border-radius\s*:\s*999px/);
  assert.doesNotMatch(css, /box-shadow\s*:/);

  const uiEmojiRe = /(?!↗)\p{Extended_Pictographic}/u;
  assert.equal(uiEmojiRe.test(html), false, 'index.html should not contain decorative UI emojis');
  assert.equal(uiEmojiRe.test(appJs), false, 'src/ui/app.js should not contain decorative UI emojis');

  const paper = extractCssVar(css, '--bg-paper');
  const warm = extractCssVar(css, '--bg-warm-tint');
  const navy = extractCssVar(css, '--bg-navy');
  const inkMain = extractCssVar(css, '--ink-main');
  const inkSec = extractCssVar(css, '--ink-secondary');
  const eyebrow = extractCssVar(css, '--ink-eyebrow');
  const onNavy = extractCssVar(css, '--ink-on-navy');

  for (const bg of [paper, warm]) {
    assert.ok(contrastRatio(inkMain, bg) >= 7.0);
    assert.ok(contrastRatio(inkSec, bg) >= 7.0);
    assert.ok(contrastRatio(eyebrow, bg) >= 7.0);
  }
  assert.ok(contrastRatio(onNavy, navy) >= 7.0);
});
