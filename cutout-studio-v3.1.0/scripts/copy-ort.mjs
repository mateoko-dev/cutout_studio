// Копирует файлы onnxruntime-web в public/ort, чтобы грузить их со своего домена (строгая CSP).
// Запускается автоматически перед dev и build. Папка public/ort в git не хранится.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const candidates = [
  path.join(root, 'node_modules/onnxruntime-web/dist'),
  path.join(root, 'node_modules/@huggingface/transformers/node_modules/onnxruntime-web/dist'),
];
const src = candidates.find((p) => fs.existsSync(p));
if (!src) {
  console.warn('[copy-ort] onnxruntime-web не найден, пропускаю (ИИ-режим работать не будет)');
  process.exit(0);
}
const dst = path.join(root, 'public/ort');
fs.mkdirSync(dst, { recursive: true });
let n = 0;
for (const f of fs.readdirSync(src)) {
  if (/^ort-wasm-simd-threaded\.(mjs|wasm)$/.test(f)) {
    fs.copyFileSync(path.join(src, f), path.join(dst, f));
    n++;
  }
}
console.log(`[copy-ort] скопировано файлов: ${n} из ${src}`);
