// Гибридное удаление фона у логотипов:
//   сначала классический алгоритм (мгновенно, сохраняет мелкий текст)
//   результат плохой (текстура/мусор) -> лёгкая нейросеть U²-Netp локально в браузере
//   совсем плохо (мелкий текст, тонкие линии) -> пользователь включает Gemini (отдельный переключатель)
import { loadImage, autoTrimDataURL, fitSquareDataURL, processLogoLocalFile, softenEdges, removeSmallAlphaIslands } from './imageProcessing';
import { boxFilter } from './guidedFilter';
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

// Нейросеть работает в 320 px и «съедает» мелкий текст внутри фигуры. Закрываем такие «дырки»:
// расширяем маску и сжимаем обратно (морфологическое закрытие), всё, что оказалось внутри силуэта, возвращается.
function closeMatte(matte, w, h, r) {
  const n = w * h;
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = matte[i] > 100 ? 1 : 0;
  const tmp = new Float32Array(n);
  const b = new Float32Array(n);
  boxFilter(a, w, h, r, b, tmp);
  for (let i = 0; i < n; i++) a[i] = b[i] > 0.001 ? 1 : 0; // расширение
  boxFilter(a, w, h, r, b, tmp);
  for (let i = 0; i < n; i++) a[i] = b[i] > 0.999 ? 1 : 0; // сжатие
  return a;
}

// Подписи рядом с эмблемой (NORTHWIND под щитом) нейросеть теряет. Берём цвет «чернил» самого логотипа
// (тёмные пиксели внутри маски) и возвращаем рядом с фигурой пиксели такого же тёмного цвета.
// Если логотип не тёмный, ничего не возвращаем: фон текстуры не должен попасть в результат.
function recoverInk(d, matte, w, h) {
  const n = w * h;
  const keep = new Uint8Array(n);
  const lum = (i) => 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  const lums = [];
  const step = Math.max(1, Math.floor(n / 20000));
  for (let i = 0; i < n; i += step) if (matte[i] > 200) lums.push(lum(i));
  if (lums.length < 50) return keep;
  lums.sort((a, b) => a - b);
  const thr = lums[Math.floor(lums.length * 0.2)];
  if (thr > 90) return keep; // нет тёмных «чернил»
  let sr = 0, sg = 0, sb = 0, c = 0;
  for (let i = 0; i < n; i += step) {
    if (matte[i] > 200 && lum(i) <= thr) {
      sr += d[i * 4]; sg += d[i * 4 + 1]; sb += d[i * 4 + 2]; c++;
    }
  }
  if (!c) return keep;
  const ir = sr / c, ig = sg / c, ib = sb / c;
  // зона поиска: расширенная маска
  const near = new Float32Array(n);
  for (let i = 0; i < n; i++) near[i] = matte[i] > 100 ? 1 : 0;
  const tmp = new Float32Array(n);
  const b = new Float32Array(n);
  boxFilter(near, w, h, Math.max(3, Math.round(Math.max(w, h) / 4)), b, tmp);
  for (let i = 0; i < n; i++) {
    if (matte[i] > 100 || b[i] < 0.002) continue;
    const dr = d[i * 4] - ir, dg = d[i * 4 + 1] - ig, db = d[i * 4 + 2] - ib;
    if (Math.sqrt(dr * dr + dg * dg + db * db) < 55 && lum(i) < 110) keep[i] = 1;
  }
  // убираем одиночный шум: оставляем пиксели, у которых есть тёмные соседи
  const out = new Uint8Array(n);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!keep[i]) continue;
      const cnt = keep[i - 1] + keep[i + 1] + keep[i - w] + keep[i + w] + keep[i - w - 1] + keep[i - w + 1] + keep[i + w - 1] + keep[i + w + 1];
      if (cnt >= 3) out[i] = 1;
    }
  }
  return out;
}

async function mlCutout(file, action, onProgress, edgeGradation = 55) {
  const c = await fileToCanvas(file);
  const w = c.width;
  const h = c.height;
  const matte = await predictMatte(c, onProgress);
  const closed = closeMatte(matte, w, h, Math.max(2, Math.round(Math.max(w, h) / 45)));
  const ctx = c.getContext('2d');
  const img = ctx.getImageData(0, 0, w, h);
  const keep = recoverInk(img.data, matte, w, h);
  for (let i = 0; i < w * h; i++) {
    const a = Math.max(matte[i], closed[i] ? 255 : 0, keep[i] ? 255 : 0);
    img.data[i * 4 + 3] = Math.min(img.data[i * 4 + 3], a);
  }
  ctx.putImageData(img, 0, 0);
  softenEdges(c, edgeGradation / 100);
  const cutUrl = c.toDataURL('image/png');
  return action === 'bg_only' ? cutUrl : fitSquareDataURL(await autoTrimDataURL(cutUrl, 'transparent', true));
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
    return mlCutout(file, action, onProgress, classicOpts.edgeGradation);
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
  return mlCutout(file, action, onProgress, classicOpts.edgeGradation);
}

/**
 * Вырезка человека нейросетью U²-Netp (для портретов цветовой метод не годится: светлое лицо на светлом фоне).
 * Возвращает PNG с прозрачным фоном; кадрирование делает standardizePortrait.
 */
export async function mlPersonCutout(file, onProgress, edgeGradation = 55) {
  const c = await fileToCanvas(file);
  const w = c.width;
  const h = c.height;
  const matte = await predictMatte(c, onProgress);
  const ctx = c.getContext('2d');
  const img = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < w * h; i++) img.data[i * 4 + 3] = Math.min(img.data[i * 4 + 3], matte[i]);
  ctx.putImageData(img, 0, 0);
  removeSmallAlphaIslands(c, 0.0012); // как в редакторе: убираем мелкие острова маски
  softenEdges(c, edgeGradation / 100);
  return c.toDataURL('image/png');
}
