// Guided filter (He et al.): подтягивает грубую маску нейросети к реальным границам изображения.
// Чистый JS без зависимостей от DOM, работает и в браузере, и в Node (стенд).

export function boxFilter(src, w, h, r, dst, tmp) {
  // быстрое усреднение в окне (2r+1)x(2r+1) через бегущие суммы, края усредняются по доступным пикселям
  for (let y = 0; y < h; y++) {
    let sum = 0;
    const row = y * w;
    for (let x = 0; x <= Math.min(r, w - 1); x++) sum += src[row + x];
    for (let x = 0; x < w; x++) {
      const x0 = x - r - 1;
      const x1 = x + r;
      if (x > 0) {
        if (x1 < w) sum += src[row + x1];
        if (x0 >= 0) sum -= src[row + x0];
      }
      const lo = Math.max(0, x - r);
      const hi = Math.min(w - 1, x + r);
      tmp[row + x] = sum / (hi - lo + 1);
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = 0; y <= Math.min(r, h - 1); y++) sum += tmp[y * w + x];
    for (let y = 0; y < h; y++) {
      const y0 = y - r - 1;
      const y1 = y + r;
      if (y > 0) {
        if (y1 < h) sum += tmp[y1 * w + x];
        if (y0 >= 0) sum -= tmp[y0 * w + x];
      }
      const lo = Math.max(0, y - r);
      const hi = Math.min(h - 1, y + r);
      dst[y * w + x] = sum / (hi - lo + 1);
    }
  }
}

/**
 * @param guide  Float32Array w*h, яркость исходного изображения 0..1
 * @param p      Float32Array w*h, грубая маска 0..1
 * @returns Float32Array w*h, уточнённая маска 0..1
 */
export function guidedFilter(guide, p, w, h, r, eps) {
  const n = w * h;
  const tmp = new Float32Array(n);
  const meanI = new Float32Array(n);
  const meanP = new Float32Array(n);
  const corrI = new Float32Array(n);
  const corrIp = new Float32Array(n);
  const buf = new Float32Array(n);

  boxFilter(guide, w, h, r, meanI, tmp);
  boxFilter(p, w, h, r, meanP, tmp);
  for (let i = 0; i < n; i++) buf[i] = guide[i] * guide[i];
  boxFilter(buf, w, h, r, corrI, tmp);
  for (let i = 0; i < n; i++) buf[i] = guide[i] * p[i];
  boxFilter(buf, w, h, r, corrIp, tmp);

  const a = new Float32Array(n);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const varI = corrI[i] - meanI[i] * meanI[i];
    const covIp = corrIp[i] - meanI[i] * meanP[i];
    a[i] = covIp / (varI + eps);
    b[i] = meanP[i] - a[i] * meanI[i];
  }
  const meanA = new Float32Array(n);
  const meanB = new Float32Array(n);
  boxFilter(a, w, h, r, meanA, tmp);
  boxFilter(b, w, h, r, meanB, tmp);
  const q = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = meanA[i] * guide[i] + meanB[i];
    q[i] = v < 0 ? 0 : v > 1 ? 1 : v;
  }
  return q;
}
