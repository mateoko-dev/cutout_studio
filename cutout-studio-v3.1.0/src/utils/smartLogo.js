// Гибридное удаление фона у логотипов:
//   сначала классический алгоритм (мгновенно, сохраняет мелкий текст)
//   результат плохой (текстура/мусор) -> лёгкая нейросеть U²-Netp локально в браузере
//   совсем плохо (мелкий текст, тонкие линии) -> пользователь включает Gemini (отдельный переключатель)
import { loadImage, autoTrimDataURL, processLogoLocalFile } from './imageProcessing';
import { predictMatte } from './mlBackground';

async function fileToCanvas(fileOrUrl) {
  const url = typeof fileOrUrl === 'string' ? fileOrUrl : URL.createObjectURL(fileOrUrl);
  try {
    const img = await loadImage(url);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    if (typeof fileOrUrl !== 'string') URL.revokeObjectURL(url);
  }
}

// Оценка результата классики: доля непрозрачных пикселей и количество «мусорных» пятнышек (шум от текстуры).
async function inspectResult(dataUrl) {
  const img = await loadImage(dataUrl);
  const k = Math.min(1, 512 / Math.max(img.width, img.height));
  const W = Math.max(1, Math.round(img.width * k));
  const H = Math.max(1, Math.round(img.height * k));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const solid = new Uint8Array(W * H);
  let o = 0;
  for (let i = 0; i < W * H; i++) {
    if (d[i * 4 + 3] > 100) {
      solid[i] = 1;
      o++;
    }
  }
  // связные компоненты (4-связность), считаем крошечные
  const seen = new Uint8Array(W * H);
  const stack = new Int32Array(W * H);
  let specks = 0;
  for (let i = 0; i < W * H; i++) {
    if (!solid[i] || seen[i]) continue;
    let sp = 0;
    let size = 0;
    stack[sp++] = i;
    seen[i] = 1;
    while (sp) {
      const p = stack[--sp];
      size++;
      const x = p % W;
      const y = (p / W) | 0;
      if (x > 0 && solid[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack[sp++] = p - 1; }
      if (x < W - 1 && solid[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack[sp++] = p + 1; }
      if (y > 0 && solid[p - W] && !seen[p - W]) { seen[p - W] = 1; stack[sp++] = p - W; }
      if (y < H - 1 && solid[p + W] && !seen[p + W]) { seen[p + W] = 1; stack[sp++] = p + W; }
    }
    if (size < 40) specks++;
  }
  const out = { ratio: o / (W * H), specks };
  console.info('[smartLogo] проверка результата классики', out);
  return out;
}

async function mlCutout(file, action, onProgress) {
  const c = await fileToCanvas(file);
  const w = c.width;
  const h = c.height;
  const matte = await predictMatte(c, onProgress);
  const ctx = c.getContext('2d');
  const img = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < w * h; i++) img.data[i * 4 + 3] = Math.min(img.data[i * 4 + 3], matte[i]);
  ctx.putImageData(img, 0, 0);
  const cutUrl = c.toDataURL('image/png');
  return action === 'bg_only' ? cutUrl : autoTrimDataURL(cutUrl, 'transparent', true);
}

/**
 * @param engine 'auto' | 'classic' | 'ai'
 * @param onInfo ({engine:'classic'|'ai', reason?:string}) => void   какой путь выбран
 * @param onProgress (percent) => void   прогресс загрузки модели
 */
export async function processLogoSmart(file, opts = {}) {
  const { action = 'bg_trim', engine = 'auto', onInfo, onProgress, ...classicOpts } = opts;
  const classic = () => processLogoLocalFile(file, { action, ...classicOpts });

  if (action === 'trim_only' || engine === 'classic') {
    onInfo?.({ engine: 'classic', reason: 'manual' });
    return classic();
  }
  if (engine === 'ai') {
    onInfo?.({ engine: 'ai', reason: 'manual' });
    return mlCutout(file, action, onProgress);
  }

  // авто: всегда сначала классика (быстро, сохраняет мелкий текст); на ИИ переходим,
  // только если результат плохой: россыпь «мусорных» пятнышек (текстура) или почти пустой кадр.
  const res = await classic();
  const q = await inspectResult(res);
  if (q.ratio > 0.02 && q.specks <= 25) {
    onInfo?.({ engine: 'classic', reason: 'ok' });
    return res;
  }
  onInfo?.({ engine: 'ai', reason: 'classic_failed' });
  return mlCutout(file, action, onProgress);
}
