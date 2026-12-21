// Демо-картинки для блока «До / После»: рисуются вектором и рендерятся в высоком разрешении (3×),
// чтобы не было «пикселей» при растягивании. Шрифты системные, внешних файлов нет.

export const DEMO_W = 480;
export const DEMO_H = 320;
const SCALE = 3;

const LOGO_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DEMO_W} ${DEMO_H}">
  <defs>
    <radialGradient id="paper" cx="0.35" cy="0.25" r="1">
      <stop offset="0" stop-color="#f7f6f2"/>
      <stop offset="1" stop-color="#dcd8cf"/>
    </radialGradient>
    <linearGradient id="emb" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff5a4f"/>
      <stop offset="1" stop-color="#c81e1e"/>
    </linearGradient>
  </defs>
  <rect width="${DEMO_W}" height="${DEMO_H}" fill="url(#paper)"/>
  <g transform="translate(240 112)">
    <rect x="-52" y="-52" width="104" height="104" rx="28" fill="url(#emb)"/>
    <circle cx="0" cy="0" r="27" fill="none" stroke="#fff" stroke-width="9"/>
    <path d="M-6 -11 L15 0 L-6 11 Z" fill="#fff"/>
  </g>
  <text x="240" y="226" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial, sans-serif"
        font-size="58" font-weight="800" letter-spacing="-1" fill="#171717">APDO<tspan fill="#c81e1e"> PRO</tspan></text>
  <text x="240" y="258" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial, sans-serif"
        font-size="13" font-weight="600" letter-spacing="6" fill="#4b4b4b">SPORT ANALYTICS</text>
</svg>`;

const PORTRAIT_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DEMO_W} ${DEMO_H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e8edf3"/>
      <stop offset="1" stop-color="#b8c3d1"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.38" r="0.55">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.75"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="skin" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f1c9a5"/>
      <stop offset="1" stop-color="#d9a37c"/>
    </linearGradient>
    <linearGradient id="neck" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#b9805c"/>
      <stop offset="0.45" stop-color="#d9a37c"/>
      <stop offset="1" stop-color="#d9a37c"/>
    </linearGradient>
    <linearGradient id="jersey" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1f2a44"/>
      <stop offset="1" stop-color="#0f1626"/>
    </linearGradient>
    <linearGradient id="hair" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#3a2a22"/>
      <stop offset="1" stop-color="#1c130f"/>
    </linearGradient>
  </defs>
  <rect width="${DEMO_W}" height="${DEMO_H}" fill="url(#bg)"/>
  <rect width="${DEMO_W}" height="${DEMO_H}" fill="url(#glow)"/>

  <!-- плечи / джерси -->
  <path d="M82 320 C86 252 150 224 240 224 C330 224 394 252 398 320 Z" fill="url(#jersey)"/>
  <path d="M82 320 C84 296 92 278 104 264 L132 320 Z" fill="#c81e1e" opacity="0.92"/>
  <path d="M398 320 C396 296 388 278 376 264 L348 320 Z" fill="#c81e1e" opacity="0.92"/>

  <!-- шея -->
  <path d="M214 176 L214 222 C226 240 254 240 266 222 L266 176 Z" fill="url(#neck)"/>
  <!-- воротник -->
  <path d="M198 226 C212 238 228 246 240 262 C252 246 268 238 282 226 C268 222 254 222 240 222 C226 222 212 222 198 226 Z" fill="#f3f4f6"/>
  <path d="M240 262 L240 232" stroke="#c81e1e" stroke-width="3" stroke-linecap="round"/>

  <!-- уши -->
  <ellipse cx="193" cy="132" rx="8" ry="13" fill="#d39a73"/>
  <ellipse cx="287" cy="132" rx="8" ry="13" fill="#d39a73"/>

  <!-- голова -->
  <ellipse cx="240" cy="128" rx="46" ry="57" fill="url(#skin)"/>

  <!-- волосы -->
  <path d="M192 118 C186 72 214 54 242 54 C274 54 298 72 290 118 C284 98 268 84 244 84 C220 84 200 98 192 118 Z" fill="url(#hair)"/>
  <path d="M196 108 C204 90 222 80 246 80 C226 90 212 98 204 118 Z" fill="#4a362b" opacity="0.7"/>

  <!-- лицо -->
  <path d="M208 108 Q222 101 233 107" stroke="#2a1d17" stroke-width="3.2" fill="none" stroke-linecap="round"/>
  <path d="M247 107 Q258 101 272 108" stroke="#2a1d17" stroke-width="3.2" fill="none" stroke-linecap="round"/>
  <ellipse cx="221" cy="124" rx="7" ry="4.2" fill="#fff"/>
  <ellipse cx="259" cy="124" rx="7" ry="4.2" fill="#fff"/>
  <circle cx="221" cy="124.4" r="3.1" fill="#3b2a20"/>
  <circle cx="259" cy="124.4" r="3.1" fill="#3b2a20"/>
  <circle cx="222.2" cy="123.2" r="1" fill="#fff"/>
  <circle cx="260.2" cy="123.2" r="1" fill="#fff"/>
  <path d="M240 128 C237 140 235 146 240 149 C245 146 243 140 240 128" fill="#c98f68" opacity="0.6"/>
  <path d="M224 156 Q240 168 256 156" stroke="#8a4636" stroke-width="2.8" fill="none" stroke-linecap="round"/>
  <ellipse cx="212" cy="146" rx="9" ry="5" fill="#e58e7d" opacity="0.28"/>
  <ellipse cx="268" cy="146" rx="9" ry="5" fill="#e58e7d" opacity="0.28"/>
  <!-- тень под подбородком -->
  <path d="M214 176 C226 188 254 188 266 176 L266 190 C254 200 226 200 214 190 Z" fill="#a8704d" opacity="0.35"/>
</svg>`;

function svgToImage(svg, w, h) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.width = w;
    img.height = h;
    img.src = url;
  });
}

// PNG data URL демо-картинки в 3× разрешении (1440×960)
export async function renderDemoSource(kind = 'logo') {
  const img = await svgToImage(kind === 'logo' ? LOGO_SVG : PORTRAIT_SVG, DEMO_W * SCALE, DEMO_H * SCALE);
  const c = document.createElement('canvas');
  c.width = DEMO_W * SCALE;
  c.height = DEMO_H * SCALE;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
