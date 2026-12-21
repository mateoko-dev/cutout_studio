// Локальное удаление фона лёгкой нейросетью U²-Netp (Apache 2.0, 4,6 МБ) прямо в браузере.
// Модель лежит в public/models, никуда не отправляется и работает офлайн. Движок: onnxruntime-web (WASM).
// Библиотека грузится лениво, пока ИИ-режим не нужен, в основной бандл она не попадает.
//
// Почему не BiRefNet_lite: проверено в браузере, его ONNX-экспорт имеет фиксированный вход 1024×1024
// и падает и на WebGPU (лимит буферов шейдера), и на WASM (std::bad_alloc). U²-Netp слабее на мелком
// тексте и тонких линиях, поэтому для таких случаев в приложении есть Gemini.
import { guidedFilter } from './guidedFilter';

const BASE = import.meta.env.BASE_URL;
const MODEL_URL = `${BASE}models/u2netp.onnx`;
const SIZE = 320;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

let sessionPromise = null;
let ortRef = null;

export function preloadMlModel() {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const ort = await import('onnxruntime-web/wasm');
      ort.env.wasm.wasmPaths = `${BASE}ort/`; // файлы раздаём со своего домена (строгая CSP), см. scripts/copy-ort.mjs
      ort.env.wasm.numThreads = 1; // без SharedArrayBuffer и COOP/COEP
      const session = await ort.InferenceSession.create(MODEL_URL, { executionProviders: ['wasm'] });
      ortRef = ort;
      return session;
    })().catch((e) => {
      sessionPromise = null; // разрешаем повторную попытку
      throw e;
    });
  }
  return sessionPromise;
}

// Возвращает Uint8ClampedArray длиной w*h (0..255): маска переднего плана.
export async function predictMatte(canvas) {
  const session = await preloadMlModel();
  const ort = ortRef;
  const w = canvas.width;
  const h = canvas.height;

  // 1) вход 320×320, прозрачное подкладываем под белый
  const small = document.createElement('canvas');
  small.width = SIZE;
  small.height = SIZE;
  const sctx = small.getContext('2d', { willReadFrequently: true });
  sctx.fillStyle = '#fff';
  sctx.fillRect(0, 0, SIZE, SIZE);
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(canvas, 0, 0, SIZE, SIZE);
  const px = sctx.getImageData(0, 0, SIZE, SIZE).data;

  let max = 1e-6;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i] > max) max = px[i];
    if (px[i + 1] > max) max = px[i + 1];
    if (px[i + 2] > max) max = px[i + 2];
  }
  const t = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    for (let c = 0; c < 3; c++) t[c * SIZE * SIZE + i] = (px[i * 4 + c] / max - MEAN[c]) / STD[c];
  }

  // 2) вывод и нормализация min-max
  const res = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, SIZE, SIZE]) });
  const o = res[session.outputNames[0]].data;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < SIZE * SIZE; i++) {
    if (o[i] < lo) lo = o[i];
    if (o[i] > hi) hi = o[i];
  }
  const mc = document.createElement('canvas');
  mc.width = SIZE;
  mc.height = SIZE;
  const mctx = mc.getContext('2d');
  const mimg = mctx.createImageData(SIZE, SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const v = Math.round((255 * (o[i] - lo)) / (hi - lo + 1e-9));
    mimg.data[i * 4] = mimg.data[i * 4 + 1] = mimg.data[i * 4 + 2] = v;
    mimg.data[i * 4 + 3] = 255;
  }
  mctx.putImageData(mimg, 0, 0);

  // 3) масштаб до размера оригинала
  const big = document.createElement('canvas');
  big.width = w;
  big.height = h;
  const bctx = big.getContext('2d', { willReadFrequently: true });
  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = 'high';
  bctx.drawImage(mc, 0, 0, w, h);
  const bd = bctx.getImageData(0, 0, w, h).data;

  // 4) подтягиваем грубую маску к реальным границам (guided filter по яркости оригинала)
  const oc = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const guide = new Float32Array(w * h);
  const p = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = oc[i * 4 + 3] / 255;
    const lum = (0.299 * oc[i * 4] + 0.587 * oc[i * 4 + 1] + 0.114 * oc[i * 4 + 2]) / 255;
    guide[i] = lum * a + (1 - a);
    p[i] = bd[i * 4] / 255;
  }
  const r = Math.max(4, Math.round(Math.max(w, h) / 60));
  const q = guidedFilter(guide, p, w, h, r, 1e-3);

  // 5) «закаляем» полупрозрачные зоны (smoothstep 0.2..0.8)
  const matte = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) {
    const u = Math.max(0, Math.min(1, (q[i] - 0.2) / 0.6));
    matte[i] = Math.round(u * u * (3 - 2 * u) * 255);
  }
  return matte;
}
