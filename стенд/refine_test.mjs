// Прототип: U²-Netp + guided filter. Сравниваем IoU/MAE до и после уточнения на синтетических логотипах.
import sharp from 'sharp';
import * as ort from 'onnxruntime-node';
import fs from 'fs';
import { guidedFilter } from '../cutout-studio-v3.1.0/src/utils/guidedFilter.js';

const S = 320, MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
const session = await ort.InferenceSession.create('models/u2netp.onnx');
const files = fs.readdirSync('logos').filter((f) => /^\d\d_.*\.png$/.test(f)).sort();

async function predict(file, w, h) {
  const px = await sharp(file).removeAlpha().resize(S, S, { fit: 'fill' }).raw().toBuffer();
  let max = 1e-6; for (const v of px) if (v > max) max = v;
  const t = new Float32Array(3 * S * S);
  for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) t[c * S * S + i] = (px[i * 3 + c] / max - MEAN[c]) / STD[c];
  const out = (await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, S, S]) }))[session.outputNames[0]].data;
  let lo = Infinity, hi = -Infinity; for (let i = 0; i < S * S; i++) { if (out[i] < lo) lo = out[i]; if (out[i] > hi) hi = out[i]; }
  const m = new Uint8Array(S * S); for (let i = 0; i < S * S; i++) m[i] = Math.round(255 * (out[i] - lo) / (hi - lo + 1e-9));
  return sharp(m, { raw: { width: S, height: S, channels: 1 } }).resize(w, h).extractChannel(0).raw().toBuffer();
}
const iouMae = (a, t) => { let I = 0, U = 0, E = 0; for (let i = 0; i < a.length; i++) { const x = a[i] > 127, y = t[i] > 127; if (x && y) I++; if (x || y) U++; E += Math.abs(a[i] - t[i]); } return [I / U, E / a.length / 255]; };

for (const f of files) {
  const name = f.replace('.png', '');
  const { data: rgb, info } = await sharp(`logos/${f}`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const truth = await sharp(`truth/${f}`).resize(w, h).greyscale().raw().toBuffer();
  const coarse = await predict(`logos/${f}`, w, h);
  const guide = new Float32Array(w * h); for (let i = 0; i < w * h; i++) guide[i] = (0.299 * rgb[i*3] + 0.587 * rgb[i*3+1] + 0.114 * rgb[i*3+2]) / 255;
  const p = new Float32Array(w * h); for (let i = 0; i < w * h; i++) p[i] = coarse[i] / 255;
  const res = [];
  for (const [r, eps] of [[8, 1e-3], [16, 1e-3], [16, 1e-2]]) {
    const q = guidedFilter(guide, p, w, h, r, eps);
    const a = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) { const v = q[i]; const u = Math.max(0, Math.min(1, (v - 0.2) / 0.6)); a[i] = Math.round(u * u * (3 - 2 * u) * 255); }
    res.push(iouMae(a, truth).map((x) => x.toFixed(3)).join('/'));
  }
  console.log(name.padEnd(22), 'грубая', iouMae(coarse, truth).map((x) => x.toFixed(3)).join('/'), '| r8', res[0], '| r16', res[1], '| r16 e1e-2', res[2]);
}
