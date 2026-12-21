// Генератор тестовых логотипов: рисует фон и логотип раздельно, чтобы получить эталонную маску (truth).
import sharp from 'sharp';
import fs from 'fs';

const W = 640, H = 640;
const FONT = `font-family="Helvetica, Arial, sans-serif" font-weight="800"`;

const emblem = (c1, c2, text = 'NORTHWIND', sub = 'STUDIO') => `
  <path d="M320 90 L500 150 V320 C500 410 420 480 320 530 C220 480 140 410 140 320 V150 Z" fill="${c1}"/>
  <path d="M320 140 L455 185 V315 C455 385 395 440 320 478 C245 440 185 385 185 315 V185 Z" fill="${c2}"/>
  <circle cx="320" cy="300" r="52" fill="${c1}"/>
  <text x="320" y="585" text-anchor="middle" ${FONT} font-size="46" fill="${c1}">${text}</text>
  <text x="320" y="625" text-anchor="middle" ${FONT} font-size="22" letter-spacing="8" fill="${c2}">${sub}</text>`;

const holes = (c) => `
  <text x="320" y="360" text-anchor="middle" ${FONT} font-size="300" fill="${c}">OBA</text>
  <text x="320" y="470" text-anchor="middle" ${FONT} font-size="64" letter-spacing="6" fill="${c}">QR&amp;A</text>`;

const thin = (c) => `
  <g fill="none" stroke="${c}" stroke-width="3">
    <circle cx="320" cy="280" r="170"/><circle cx="320" cy="280" r="140" stroke-width="2"/>
    <path d="M150 280 H490 M320 110 V450" stroke-width="2"/>
    <path d="M200 160 L440 400 M440 160 L200 400" stroke-width="1.5"/>
  </g>
  <text x="320" y="520" text-anchor="middle" font-family="Helvetica, Arial" font-weight="300" font-size="34" letter-spacing="10" fill="${c}">THIN LINE CO</text>
  <text x="320" y="560" text-anchor="middle" font-family="Helvetica, Arial" font-weight="300" font-size="16" letter-spacing="6" fill="${c}">EST. 2026 · LOGISTICS</text>`;

const wordmark = (c) => `
  <text x="320" y="345" text-anchor="middle" ${FONT} font-size="110" letter-spacing="-3" fill="${c}">fluxora</text>
  <rect x="120" y="370" width="400" height="10" rx="5" fill="${c}"/>`;

const noise = () => {
  let s = ''; let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) {
    const g = 150 + Math.floor(r() * 90);
    s += `<rect x="${(r() * W) | 0}" y="${(r() * H) | 0}" width="${2 + (r() * 14) | 0}" height="${2 + (r() * 14) | 0}" fill="rgb(${g},${g - 10},${g - 25})" opacity="0.6"/>`;
  }
  return s;
};

// имя, фон (svg), логотип (svg), тень (svg, часть фона)
const cases = [
  ['01_flat_white',        `<rect width="100%" height="100%" fill="#ffffff"/>`, emblem('#12326b', '#e8b923')],
  ['02_flat_color_bg',     `<rect width="100%" height="100%" fill="#c8102e"/>`, emblem('#ffffff', '#ffd9de')],
  ['03_gradient_bg',       `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b2a49"/><stop offset="1" stop-color="#7b3fa0"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>`, emblem('#ffffff', '#f4c542')],
  ['04_shadow_on_grey',    `<rect width="100%" height="100%" fill="#e9eaee"/>`, emblem('#0f6b4f', '#bfe8d6'), `<g filter="url(#sh)" opacity="0.55">${emblem('#000', '#000')}</g>`],
  ['05_texture_bg',        `<rect width="100%" height="100%" fill="#bdb29a"/>${noise()}`, emblem('#2b1b12', '#f0e3c4')],
  ['06_light_on_light',    `<rect width="100%" height="100%" fill="#fbfbf6"/>`, emblem('#e9e2b8', '#f5f0d4')],
  ['07_thin_lines',        `<rect width="100%" height="100%" fill="#ffffff"/>`, thin('#222222')],
  ['08_letter_holes',      `<rect width="100%" height="100%" fill="#f2f2f2"/>`, holes('#111111')],
  ['09_soft_photo_bg',     `<defs><radialGradient id="r" cx="0.35" cy="0.3" r="0.9"><stop offset="0" stop-color="#9fd3e6"/><stop offset="0.6" stop-color="#4f8aa6"/><stop offset="1" stop-color="#1d3b4f"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#r)"/>`, emblem('#ffffff', '#102a3a')],
  ['10_wordmark_near_bg',  `<rect width="100%" height="100%" fill="#3a3f8f"/>`, wordmark('#4b52b8')],
];

fs.mkdirSync('logos', { recursive: true });
fs.mkdirSync('truth', { recursive: true });
const svg = (inner) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/><feOffset dx="14" dy="18"/></filter></defs>${inner}</svg>`);

for (const [name, bg, fg, shadow = ''] of cases) {
  // композит: фон + тень + логотип
  await sharp(svg(bg + shadow + fg)).png().toFile(`logos/${name}.png`);
  // эталон: только логотип на прозрачном, берём альфу
  const a = await sharp(svg(fg)).ensureAlpha().extractChannel(3).png().toBuffer();
  await sharp(a).toFile(`truth/${name}.png`);
}
console.log('готово:', cases.length, 'логотипов');
