// Прогон: для каждого логотипа и метода -> маска -> RGBA -> автообрезка -> квадрат 1:1.
// Метрики (если есть эталон в truth/): IoU маски и средняя ошибка альфы. Время: после прогрева.
import sharp from 'sharp';
import * as ort from 'onnxruntime-node';
import fs from 'fs';
import path from 'path';

const OUT = 512, PAD = 0.08;
const R = process.env.RESULTS || 'results';
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

const MODELS = [
  { id: 'u2netp',    label: 'U²-Netp',          file: 'models/u2netp.onnx',            size: 320,  std: STD,        norm: 'max',   out: 'minmax' },
  { id: 'isnet',     label: 'IS-Net general',   file: 'models/isnet-general-use.onnx', size: 1024, std: [1, 1, 1],  norm: 'max',   out: 'minmax' },
  { id: 'birefnet',  label: 'BiRefNet_lite',    file: 'models/birefnet_lite.onnx',     size: Number(process.env.BF_SIZE || 1024), std: STD,        norm: '255',   out: 'sigmoid' },
];

async function loadRGB(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

// ---------- ML ----------
async function runModel(session, cfg, file, w, h) {
  const S = cfg.size;
  const px = await sharp(file).removeAlpha().resize(S, S, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer();
  let max = 1e-6;
  if (cfg.norm === 'max') for (let i = 0; i < px.length; i++) if (px[i] > max) max = px[i];
  const div = cfg.norm === 'max' ? max : 255;
  const t = new Float32Array(3 * S * S);
  for (let i = 0; i < S * S; i++)
    for (let c = 0; c < 3; c++) t[c * S * S + i] = (px[i * 3 + c] / div - MEAN[c]) / cfg.std[c];
  const feeds = { [session.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, S, S]) };
  const res = await session.run(feeds);
  const o = res[session.outputNames[0]].data;
  const m = new Uint8Array(S * S);
  if (cfg.out === 'minmax') {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < S * S; i++) { if (o[i] < lo) lo = o[i]; if (o[i] > hi) hi = o[i]; }
    for (let i = 0; i < S * S; i++) m[i] = Math.round(255 * (o[i] - lo) / (hi - lo + 1e-9));
  } else {
    for (let i = 0; i < S * S; i++) m[i] = Math.round(255 / (1 + Math.exp(-o[i])));
  }
  const out = await sharp(m, { raw: { width: S, height: S, channels: 1 } }).resize(w, h, { kernel: 'lanczos3' }).extractChannel(0).raw().toBuffer();
  if (out.length !== w * h) throw new Error(`маска имеет длину ${out.length}, ожидалось ${w * h}`);
  return out;
}

// ---------- простая заливка от краёв (БАЗА для сравнения; это НЕ настоящий алгоритм приложения) ----------
function floodBaseline(rgb, w, h, tol = 38) {
  const bg = [];
  const pts = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]];
  for (const [x, y] of pts) bg.push([rgb[(y * w + x) * 3], rgb[(y * w + x) * 3 + 1], rgb[(y * w + x) * 3 + 2]]);
  const near = (i) => bg.some((b) => Math.hypot(rgb[i * 3] - b[0], rgb[i * 3 + 1] - b[1], rgb[i * 3 + 2] - b[2]) <= tol);
  const alpha = new Uint8Array(w * h).fill(255);
  const q = new Int32Array(w * h); let qs = 0, qe = 0;
  const seen = new Uint8Array(w * h);
  const push = (i) => { if (!seen[i] && near(i)) { seen[i] = 1; q[qe++] = i; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (qs < qe) {
    const i = q[qs++]; alpha[i] = 0;
    const x = i % w, y = (i / w) | 0;
    if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (y > 0) push(i - w); if (y < h - 1) push(i + w);
  }
  return Buffer.from(alpha);
}

// ---------- сборка результата ----------
async function finish(file, alpha, w, h, outPath) {
  const rgb = await sharp(file).removeAlpha().raw().toBuffer();
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) { rgba[i*4] = rgb[i*3]; rgba[i*4+1] = rgb[i*3+1]; rgba[i*4+2] = rgb[i*3+2]; rgba[i*4+3] = alpha[i]; }
  // автообрезка по альфе > 16
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (alpha[y*w+x] > 16) { if (x<x0)x0=x; if (x>x1)x1=x; if (y<y0)y0=y; if (y>y1)y1=y; }
  if (x1 < 0) { await sharp({ create: { width: OUT, height: OUT, channels: 4, background: { r:0,g:0,b:0,alpha:0 } } }).png().toFile(outPath); return { empty: true }; }
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const inner = Math.round(OUT * (1 - 2 * PAD));
  const cropped = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: x0, top: y0, width: cw, height: ch })
    .resize(inner, inner, { fit: 'contain', background: { r:0,g:0,b:0,alpha:0 }, kernel: 'lanczos3' }).png().toBuffer();
  await sharp({ create: { width: OUT, height: OUT, channels: 4, background: { r:0,g:0,b:0,alpha:0 } } })
    .composite([{ input: cropped, gravity: 'centre' }]).png().toFile(outPath);
  return { empty: false };
}

function metrics(alpha, truth) {
  let inter = 0, uni = 0, err = 0;
  for (let i = 0; i < alpha.length; i++) {
    const a = alpha[i] > 127, t = truth[i] > 127;
    if (a && t) inter++; if (a || t) uni++;
    err += Math.abs(alpha[i] - truth[i]);
  }
  return { iou: uni ? inter / uni : 1, mae: err / alpha.length / 255 };
}

// ---------- main ----------
const files = fs.readdirSync('logos').filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort();
const sessions = {};
for (const m of MODELS) {
  const t0 = Date.now();
  sessions[m.id] = await ort.InferenceSession.create(m.file, { executionProviders: ['cpu'], graphOptimizationLevel: 'all' });
  console.log(`загружена ${m.label} за ${Date.now() - t0} мс; вход ${sessions[m.id].inputNames}, выход ${sessions[m.id].outputNames}`);
}
const methods = [{ id: 'flood', label: 'Простая заливка (база)' }, ...MODELS];
const results = [];

// прогрев
{
  const f = path.join('logos', files[0]); const { w, h } = await loadRGB(f);
  for (const m of MODELS) await runModel(sessions[m.id], m, f, w, h);
}

for (const f of files) {
  const name = f.replace(/\.[^.]+$/, '');
  const file = path.join('logos', f);
  const { data: rgb, w, h } = await loadRGB(file);
  fs.mkdirSync(`${R}/${name}`, { recursive: true });
  await sharp(file).resize(OUT, OUT, { fit: 'contain', background: '#fff' }).png().toFile(`${R}/${name}/original.png`);
  const truthPath = path.join('truth', name + '.png');
  const truth = fs.existsSync(truthPath) ? await sharp(truthPath).resize(w, h).greyscale().raw().toBuffer() : null;
  const row = { name, w, h, hasTruth: !!truth, m: {} };
  for (const m of methods) {
    const t0 = performance.now();
    const alpha = m.id === 'flood' ? floodBaseline(rgb, w, h) : await runModel(sessions[m.id], m, file, w, h);
    const ms = performance.now() - t0;
    await finish(file, alpha, w, h, `${R}/${name}/${m.id}.png`);
    row.m[m.id] = { ms: Math.round(ms), ...(truth ? metrics(alpha, truth) : {}) };
    console.log(name.padEnd(24), m.id.padEnd(9), String(Math.round(ms)).padStart(6), 'мс', truth ? `IoU ${row.m[m.id].iou.toFixed(3)} MAE ${row.m[m.id].mae.toFixed(3)}` : '');
  }
  results.push(row);
}
fs.writeFileSync(`${R}/summary.json`, JSON.stringify({ methods: methods.map(({ id, label }) => ({ id, label })), results }, null, 1));
