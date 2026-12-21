import { renderDemoSource } from './demoArt';
import { boxFilter } from './guidedFilter';
export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = src;
  });
}

// Perceptual Redmean RGB distance normalized to 0..255 scale
export function perceptualColorDist(r1, g1, b1, r2, g2, b2) {
  const rmean = 0.5 * (r1 + r2);
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  const wr = 2 + rmean / 256;
  const wg = 4;
  const wb = 2 + (255 - rmean) / 256;
  return Math.sqrt((wr * dr * dr + wg * dg * dg + wb * db * db) / 3);
}

function hexToRgbTuple(hex) {
  const clean = (hex || '#ffffff').replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

// Punctuation-safe alpha dust cleanup (preserves crisp dots on i, ї, !, ®)
export function removeSmallAlphaIslands(canvas, minAreaRatio = 0.0012) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const total = w * h;

  const visited = new Uint8Array(total);
  const labels = new Int32Array(total);
  const compSizes = [0];
  const compPeakAlpha = [0];
  const queue = new Int32Array(total);
  let compId = 0;
  let maxCompSize = 0;

  for (let i = 0; i < total; i++) {
    if (!visited[i] && d[i * 4 + 3] > 20) {
      compId++;
      let head = 0;
      let tail = 0;
      queue[tail++] = i;
      visited[i] = 1;
      labels[i] = compId;
      let size = 0;
      let peakA = 0;

      while (head < tail) {
        const cur = queue[head++];
        size++;
        const a = d[cur * 4 + 3];
        if (a > peakA) peakA = a;
        const x0 = cur % w;
        const nbs = [cur - 1, cur + 1, cur - w, cur + w];
        for (let k = 0; k < 4; k++) {
          const n = nbs[k];
          if (n < 0 || n >= total) continue;
          if (Math.abs((n % w) - x0) > 1) continue;
          if (!visited[n] && d[n * 4 + 3] > 20) {
            visited[n] = 1;
            labels[n] = compId;
            queue[tail++] = n;
          }
        }
      }
      compSizes.push(size);
      compPeakAlpha.push(peakA);
      if (size > maxCompSize) maxCompSize = size;
    }
  }

  if (maxCompSize === 0) return canvas;
  const minKeep = Math.max(12, Math.round(maxCompSize * minAreaRatio));

  for (let i = 0; i < total; i++) {
    const lid = labels[i];
    if (lid === 0) {
      if (d[i * 4 + 3] <= 20) d[i * 4 + 3] = 0;
    } else if (compSizes[lid] < minKeep) {
      const isCrispDot = compSizes[lid] >= 8 && compPeakAlpha[lid] >= 235;
      if (!isCrispDot) d[i * 4 + 3] = 0;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

// Detect dominant perimeter background palette (handles white, dark, colored, gradients & checkerboards)
export function detectSmartBgPalette(data, w, h) {
  const bins = new Map();
  let totalOpaqueBorder = 0;
  let transparentBorder = 0;
  let totalBorderSamples = 0;

  const pushSample = (x, y, sideBit) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    totalBorderSamples++;
    const i4 = (y * w + x) * 4;
    const a = data[i4 + 3];
    if (a < 25) {
      transparentBorder++;
      return;
    }
    if (a < 175) return;
    totalOpaqueBorder++;
    const r = data[i4];
    const g = data[i4 + 1];
    const b = data[i4 + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    let entry = bins.get(key);
    if (!entry) {
      entry = { count: 0, sr: 0, sg: 0, sb: 0, sides: 0 };
      bins.set(key, entry);
    }
    entry.count++;
    entry.sr += r;
    entry.sg += g;
    entry.sb += b;
    entry.sides |= sideBit;
  };

  for (let x = 0; x < w; x++) {
    pushSample(x, 0, 1);
    if (h > 2) pushSample(x, 1, 1);
    pushSample(x, h - 1, 2);
    if (h > 3) pushSample(x, h - 2, 2);
  }
  for (let y = 2; y < h - 2; y++) {
    pushSample(0, y, 4);
    if (w > 2) pushSample(1, y, 4);
    pushSample(w - 1, y, 8);
    if (w > 3) pushSample(w - 2, y, 8);
  }

  const alreadyTransparent =
    totalBorderSamples > 0 && transparentBorder / totalBorderSamples > 0.65;

  if (totalOpaqueBorder === 0) {
    return { palette: [[255, 255, 255]], alreadyTransparent: true };
  }

  const sortedBins = [...bins.values()].sort((a, b) => b.count - a.count);
  const clusters = [];

  for (const bin of sortedBins) {
    const cr = bin.sr / bin.count;
    const cg = bin.sg / bin.count;
    const cb = bin.sb / bin.count;
    let merged = false;
    for (const cl of clusters) {
      const mr = cl.sr / cl.count;
      const mg = cl.sg / cl.count;
      const mb = cl.sb / cl.count;
      if (perceptualColorDist(cr, cg, cb, mr, mg, mb) <= 22) {
        cl.count += bin.count;
        cl.sr += bin.sr;
        cl.sg += bin.sg;
        cl.sb += bin.sb;
        cl.sides |= bin.sides;
        merged = true;
        break;
      }
    }
    if (!merged) {
      clusters.push({ ...bin });
    }
  }

  clusters.sort((a, b) => b.count - a.count);
  const palette = [];
  const countBits = (m) =>
    (m & 1 ? 1 : 0) + (m & 2 ? 1 : 0) + (m & 4 ? 1 : 0) + (m & 8 ? 1 : 0);

  for (let i = 0; i < Math.min(4, clusters.length); i++) {
    const cl = clusters[i];
    const sideCount = countBits(cl.sides);
    if (i === 0 || (cl.count >= totalOpaqueBorder * 0.08 && sideCount >= 2)) {
      palette.push([cl.sr / cl.count, cl.sg / cl.count, cl.sb / cl.count]);
    }
  }

  return { palette, alreadyTransparent };
}

/**
 * Smart Background & Enclosed Letter-Counter Removal Engine
 * - Removes white, black, colored, multi-stop gradient, or baked PNG checkerboard backgrounds
 * - Detects and clears enclosed counters inside letters (А, Р, Д, О, В, B, R, P, O, Q, 0, 4, 6, 8, 9)
 * - Preserves shields/frames that contain disconnected floating emblems inside
 * - Applies continuous alpha gradation ramp + RGB color decontamination (zero halo)
 */
export function smartRemoveBgCanvas(
  canvas,
  {
    tolerance = 38,
    edgeGradation = 55,
    cleanLetterHoles = true,
    targetHex = null,
    smooth,
  } = {}
) {
  const w = canvas.width;
  const h = canvas.height;
  if (w < 2 || h < 2) return canvas;

  const effGradation =
    edgeGradation !== undefined
      ? edgeGradation
      : smooth !== undefined
      ? Math.min(100, Math.round(smooth * 25))
      : 55;

  const ctx = canvas.getContext('2d');
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const total = w * h;

  let palette = [];
  if (targetHex) {
    palette = [hexToRgbTuple(targetHex)];
  } else {
    const det = detectSmartBgPalette(d, w, h);
    if (det.alreadyTransparent && !targetHex) {
      removeSmallAlphaIslands(canvas, 0.001);
      return canvas;
    }
    palette = det.palette;
  }

  const dPal = new Float32Array(total);
  const nearIdx = new Uint8Array(total);

  for (let i = 0; i < total; i++) {
    const i4 = i * 4;
    const r = d[i4];
    const g = d[i4 + 1];
    const b = d[i4 + 2];
    let best = 999;
    let bestK = 0;
    for (let k = 0; k < palette.length; k++) {
      const dist = perceptualColorDist(r, g, b, palette[k][0], palette[k][1], palette[k][2]);
      if (dist < best) {
        best = dist;
        bestK = k;
      }
    }
    dPal[i] = best;
    nearIdx[i] = bestK;
  }

  // 1. 4-connected gradient-adaptive outer flood fill
  const outerMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const maxGradTol = tolerance * 1.48;
  const stepTol = Math.max(4.5, Math.min(11, tolerance * 0.24));

  const trySeed = (idx) => {
    if (!outerMask[idx] && (d[idx * 4 + 3] <= 20 || dPal[idx] <= tolerance)) {
      outerMask[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    trySeed(x);
    trySeed((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y++) {
    trySeed(y * w);
    trySeed(y * w + (w - 1));
  }

  while (qHead < qTail) {
    const idx = queue[qHead++];
    const x0 = idx % w;
    const i4 = idx * 4;
    const ur = d[i4];
    const ug = d[i4 + 1];
    const ub = d[i4 + 2];

    const nbs = [idx - 1, idx + 1, idx - w, idx + w];
    for (let k = 0; k < 4; k++) {
      const n = nbs[k];
      if (n < 0 || n >= total || outerMask[n]) continue;
      if (Math.abs((n % w) - x0) > 1) continue;

      const n4 = n * 4;
      if (d[n4 + 3] <= 20 || dPal[n] <= tolerance) {
        outerMask[n] = 1;
        queue[qTail++] = n;
      } else if (dPal[n] <= maxGradTol) {
        const stepD = perceptualColorDist(ur, ug, ub, d[n4], d[n4 + 1], d[n4 + 2]);
        if (stepD <= stepTol) {
          outerMask[n] = 1;
          queue[qTail++] = n;
        }
      }
    }
  }

  const bgMask = new Uint8Array(outerMask);

  // 2. Enclosed Letter-Counter & Text-Hole Detection (А, Р, Д, О, В, B, R, P, O, Q, 0, 4, 6, 8, 9)
  if (cleanLetterHoles) {
    let fgMinX = w, fgMaxX = -1, fgMinY = h, fgMaxY = -1;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        if (!outerMask[row + x] && d[(row + x) * 4 + 3] > 25) {
          if (x < fgMinX) fgMinX = x;
          if (x > fgMaxX) fgMaxX = x;
          if (y < fgMinY) fgMinY = y;
          if (y > fgMaxY) fgMaxY = y;
        }
      }
    }

    // Компоненты переднего плана: «буквой» считаем только компонент, у которого есть минимум 2 похожих по размеру
    // соседа (так выглядит слово). Крупная эмблема с белой кнопкой/значком внутри соседей такого размера не имеет,
    // поэтому её внутренние светлые элементы остаются.
    const compId = new Int32Array(total).fill(-1);
    const compAreas = [];
    {
      const st = new Int32Array(total);
      for (let i = 0; i < total; i++) {
        if (outerMask[i] || d[i * 4 + 3] <= 20 || compId[i] >= 0) continue;
        const id = compAreas.length;
        let sp = 0;
        let area = 0;
        st[sp++] = i;
        compId[i] = id;
        while (sp) {
          const pI = st[--sp];
          area++;
          const px = pI % w;
          const nb = [px > 0 ? pI - 1 : -1, px < w - 1 ? pI + 1 : -1, pI - w, pI + w];
          for (let k = 0; k < 4; k++) {
            const n = nb[k];
            if (n < 0 || n >= total || compId[n] >= 0 || outerMask[n] || d[n * 4 + 3] <= 20) continue;
            compId[n] = id;
            st[sp++] = n;
          }
        }
        compAreas.push(area);
      }
    }
    const letterLike = compAreas.map((a, i) => {
      if (a < 6) return false;
      let sib = 0;
      for (let j = 0; j < compAreas.length; j++) {
        if (j === i || compAreas[j] < 6) continue;
        const r = compAreas[j] / a;
        if (r >= 0.2 && r <= 5) sib++;
        if (sib >= 2) return true;
      }
      return false;
    });

    if (fgMaxX >= fgMinX && fgMaxY >= fgMinY) {
      const fgArea = Math.max(1, (fgMaxX - fgMinX + 1) * (fgMaxY - fgMinY + 1));
      const holeTol = tolerance * 1.05;
      const visitedHole = new Uint8Array(total);
      const holeComp = new Int32Array(total);

      for (let start = 0; start < total; start++) {
        if (
          outerMask[start] ||
          visitedHole[start] ||
          d[start * 4 + 3] <= 20 ||
          dPal[start] > holeTol ||
          compId[start] < 0 ||
          !letterLike[compId[start]]
        ) {
          continue;
        }

        let hHead = 0;
        let hTail = 0;
        holeComp[hTail++] = start;
        visitedHole[start] = 1;

        let minX = start % w;
        let maxX = minX;
        let minY = (start / w) | 0;
        let maxY = minY;
        let touchesEdge = false;

        let sumR = 0, sumG = 0, sumB = 0;
        let borderR = 0, borderG = 0, borderB = 0, borderCnt = 0;

        while (hHead < hTail) {
          const cur = holeComp[hHead++];
          const cx = cur % w;
          const cy = (cur / w) | 0;
          if (cx === 0 || cx === w - 1 || cy === 0 || cy === h - 1) touchesEdge = true;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          const c4 = cur * 4;
          sumR += d[c4];
          sumG += d[c4 + 1];
          sumB += d[c4 + 2];

          const nbs = [cur - 1, cur + 1, cur - w, cur + w];
          for (let k = 0; k < 4; k++) {
            const n = nbs[k];
            if (n < 0 || n >= total) continue;
            if (Math.abs((n % w) - cx) > 1) continue;

            if (!outerMask[n] && d[n * 4 + 3] > 20 && dPal[n] <= holeTol) {
              if (!visitedHole[n]) {
                visitedHole[n] = 1;
                holeComp[hTail++] = n;
              }
            } else if (!outerMask[n] && d[n * 4 + 3] > 60) {
              const b4 = n * 4;
              borderR += d[b4];
              borderG += d[b4 + 1];
              borderB += d[b4 + 2];
              borderCnt++;
            }
          }
        }

        const area = hTail;
        if (touchesEdge || area > fgArea * 0.20 || borderCnt === 0) continue;

        const meanR = sumR / area;
        const meanG = sumG / area;
        const meanB = sumB / area;

        if (area > 12) {
          let varSum = 0;
          for (let idx = 0; idx < area; idx++) {
            const p4 = holeComp[idx] * 4;
            const dr = d[p4] - meanR;
            const dg = d[p4 + 1] - meanG;
            const db = d[p4 + 2] - meanB;
            varSum += (dr * dr + dg * dg + db * db) / 3;
          }
          const std = Math.sqrt(varSum / area);
          if (std > Math.max(22, tolerance * 0.65)) continue;
        }

        const strokeContrast = perceptualColorDist(
          meanR,
          meanG,
          meanB,
          borderR / borderCnt,
          borderG / borderCnt,
          borderB / borderCnt
        );
        if (strokeContrast < Math.max(14, tolerance * 0.55)) continue;

        const hw = maxX - minX + 1;
        const hh = maxY - minY + 1;
        const pad = Math.max(14, Math.round(Math.max(hw, hh) * 1.35));
        const sx0 = Math.max(0, minX - pad);
        const sx1 = Math.min(w - 1, maxX + pad);
        const sy0 = Math.max(0, minY - pad);
        const sy1 = Math.min(h - 1, maxY + pad);

        let outR = 0, outG = 0, outB = 0, outCnt = 0;
        const stepSample = Math.max(1, Math.floor(Math.max(sx1 - sx0, sy1 - sy0) / 40));
        for (let sy = sy0; sy <= sy1; sy += stepSample) {
          const rOff = sy * w;
          for (let sx = sx0; sx <= sx1; sx += stepSample) {
            const p = rOff + sx;
            if (outerMask[p] && d[p * 4 + 3] > 160) {
              outR += d[p * 4];
              outG += d[p * 4 + 1];
              outB += d[p * 4 + 2];
              outCnt++;
            }
          }
        }
        if (outCnt > 0) {
          const localDist = perceptualColorDist(
            meanR,
            meanG,
            meanB,
            outR / outCnt,
            outG / outCnt,
            outB / outCnt
          );
          if (localDist > tolerance * 1.05) continue;
        }

        // Topological check: ensure no disconnected graphic emblem floats inside this region
        const bx0 = Math.max(0, minX - 1);
        const bx1 = Math.min(w - 1, maxX + 1);
        const by0 = Math.max(0, minY - 1);
        const by1 = Math.min(h - 1, maxY + 1);
        const bwBox = bx1 - bx0 + 1;
        const bhBox = by1 - by0 + 1;
        const boxTotal = bwBox * bhBox;

        const holeLocal = new Uint8Array(boxTotal);
        for (let idx = 0; idx < area; idx++) {
          const p = holeComp[idx];
          const lx = (p % w) - bx0;
          const ly = ((p / w) | 0) - by0;
          holeLocal[ly * bwBox + lx] = 1;
        }

        const extFg = new Uint8Array(boxTotal);
        const fq = new Int32Array(boxTotal);
        let fHead = 0, fTail = 0;

        const seedBox = (lx, ly) => {
          const li = ly * bwBox + lx;
          if (!holeLocal[li] && !extFg[li]) {
            extFg[li] = 1;
            fq[fTail++] = li;
          }
        };

        for (let lx = 0; lx < bwBox; lx++) {
          seedBox(lx, 0);
          seedBox(lx, bhBox - 1);
        }
        for (let ly = 1; ly < bhBox - 1; ly++) {
          seedBox(0, ly);
          seedBox(bwBox - 1, ly);
        }

        while (fHead < fTail) {
          const curL = fq[fHead++];
          const lx = curL % bwBox;
          const ly = (curL / bwBox) | 0;
          for (let dy = -1; dy <= 1; dy++) {
            const ny = ly + dy;
            if (ny < 0 || ny >= bhBox) continue;
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = lx + dx;
              if (nx < 0 || nx >= bwBox) continue;
              const ni = ny * bwBox + nx;
              if (!holeLocal[ni] && !extFg[ni]) {
                extFg[ni] = 1;
                fq[fTail++] = ni;
              }
            }
          }
        }

        let floatingPixels = 0;
        for (let li = 0; li < boxTotal; li++) {
          if (!holeLocal[li] && !extFg[li]) floatingPixels++;
        }
        if (floatingPixels > Math.max(8, area * 0.08)) continue;

        for (let idx = 0; idx < area; idx++) {
          bgMask[holeComp[idx]] = 1;
        }
      }
    }
  }

  // 3. Apply background removal + continuous edge gradation & RGB color decontamination
  const bandRadius = Math.max(1, 1 + Math.round(effGradation / 38));
  const tInner = tolerance * (1 - 0.34 * (effGradation / 100));
  const tOuter = tolerance + 4 + effGradation * 0.68;
  const defringeWeight = Math.min(1, effGradation / 42);

  for (let i = 0; i < total; i++) {
    if (bgMask[i]) {
      d[i * 4 + 3] = 0;
    }
  }

  if (effGradation > 0) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (bgMask[idx] || d[idx * 4 + 3] === 0) continue;

        let touchesBg = false;
        let bgR = 0, bgG = 0, bgB = 0, bgCnt = 0;

        for (let dy = -bandRadius; dy <= bandRadius; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -bandRadius; dx <= bandRadius; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const nIdx = ny * w + nx;
            if (bgMask[nIdx]) {
              touchesBg = true;
              const n4 = nIdx * 4;
              bgR += d[n4];
              bgG += d[n4 + 1];
              bgB += d[n4 + 2];
              bgCnt++;
            }
          }
        }

        if (!touchesBg) continue;

        const i4 = idx * 4;
        const refBg =
          bgCnt > 0
            ? [bgR / bgCnt, bgG / bgCnt, bgB / bgCnt]
            : palette[nearIdx[idx]];

        const dist = perceptualColorDist(
          d[i4],
          d[i4 + 1],
          d[i4 + 2],
          refBg[0],
          refBg[1],
          refBg[2]
        );

        if (dist < tOuter) {
          const rawT = Math.max(0, Math.min(1, (dist - tInner) / Math.max(1, tOuter - tInner)));
          const alphaFactor = rawT * rawT * (3 - 2 * rawT);
          d[i4 + 3] = Math.round(d[i4 + 3] * alphaFactor);

          if (alphaFactor > 0.06 && alphaFactor < 0.97 && defringeWeight > 0) {
            const inv = 1 - alphaFactor;
            const cleanR = Math.max(0, Math.min(255, (d[i4] - inv * refBg[0]) / alphaFactor));
            const cleanG = Math.max(0, Math.min(255, (d[i4 + 1] - inv * refBg[1]) / alphaFactor));
            const cleanB = Math.max(0, Math.min(255, (d[i4 + 2] - inv * refBg[2]) / alphaFactor));

            d[i4] = Math.round(d[i4] * (1 - defringeWeight) + cleanR * defringeWeight);
            d[i4 + 1] = Math.round(d[i4 + 1] * (1 - defringeWeight) + cleanG * defringeWeight);
            d[i4 + 2] = Math.round(d[i4 + 2] * (1 - defringeWeight) + cleanB * defringeWeight);
          }
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  removeSmallAlphaIslands(canvas, 0.0009);
  return canvas;
}

export const floodFillRemoveBgCanvas = smartRemoveBgCanvas;


/**
 * Сглаживание краёв после вырезки: движок даёт бинарный альфа-канал (0 или 255), отсюда «ступеньки».
 * 1) альфа размывается и пропускается через S-кривую: получается честное сглаживание по краю
 * 2) цвет краевых пикселей берётся из ближайшей внутренней области, чтобы не было светлого/тёмного ободка
 * @param amount 0..1 сила (связана с ползунком «Плавність краю та анти-ореол»)
 */
export function softenEdges(canvas, amount = 0.55) {
  const w = canvas.width;
  const h = canvas.height;
  if (!w || !h || amount <= 0) return canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const n = w * h;

  const a = new Float32Array(n);
  let hasAlpha = false;
  for (let i = 0; i < n; i++) {
    a[i] = d[i * 4 + 3] / 255;
    if (a[i] < 0.99) hasAlpha = true;
  }
  if (!hasAlpha) return canvas;

  const r = Math.max(1, Math.round((Math.max(w, h) / 900) * (0.6 + amount)));
  const tmp = new Float32Array(n);
  const b1 = new Float32Array(n);
  const b2 = new Float32Array(n);
  boxFilter(a, w, h, r, b1, tmp);
  boxFilter(b1, w, h, r, b2, tmp);

  const k = 0.5 * (0.3 + 0.7 * amount); // полуширина «рампы» вокруг 0.5
  const na = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (a[i] > 0.99 && b2[i] > 0.97) {
      na[i] = 1; // внутренность
      continue;
    }
    if (a[i] < 0.01 && b2[i] < 0.03) {
      na[i] = 0; // далёкий фон
      continue;
    }
    const u = Math.max(0, Math.min(1, (b2[i] - (0.5 - k)) / (2 * k)));
    let v = u * u * (3 - 2 * u);
    // тонкие линии (1-2 px) не должны пропадать
    if (a[i] > 0.99 && v < 0.7 && b2[i] < 0.6) v = 0.7;
    na[i] = v;
  }

  // «твёрдые» пиксели, откуда берём цвет: непрозрачные и не на границе
  const solid = new Uint8Array(n);
  for (let i = 0; i < n; i++) solid[i] = a[i] > 0.99 && b2[i] > 0.9 ? 1 : 0;

  const R = r + 3;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const v = na[i];
      if (v <= 0 || v >= 1) {
        d[i * 4 + 3] = Math.round(v * 255);
        continue;
      }
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let cnt = 0;
      const y0 = Math.max(0, y - R);
      const y1 = Math.min(h - 1, y + R);
      const x0 = Math.max(0, x - R);
      const x1 = Math.min(w - 1, x + R);
      for (let yy = y0; yy <= y1; yy++) {
        for (let xx = x0; xx <= x1; xx++) {
          const j = yy * w + xx;
          if (solid[j]) {
            sr += d[j * 4];
            sg += d[j * 4 + 1];
            sb += d[j * 4 + 2];
            cnt++;
          }
        }
      }
      if (cnt > 0) {
        d[i * 4] = Math.round(sr / cnt);
        d[i * 4 + 1] = Math.round(sg / cnt);
        d[i * 4 + 2] = Math.round(sb / cnt);
        d[i * 4 + 3] = Math.round(v * 255);
      } else if (a[i] > 0.5) {
        d[i * 4 + 3] = Math.round(v * 255); // нет внутренней области рядом (тонкая линия): оставляем свой цвет
      } else {
        d[i * 4 + 3] = 0; // иначе получился бы тёмный/светлый ободок
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function ensureTransparentCanvas(canvas, options = {}) {
  const ctx = canvas.getContext('2d');
  const { width: w, height: h } = canvas;
  const d = ctx.getImageData(0, 0, w, h).data;
  const det = detectSmartBgPalette(d, w, h);
  if (det.alreadyTransparent) {
    removeSmallAlphaIslands(canvas, 0.001);
    return canvas;
  }
  const out = smartRemoveBgCanvas(canvas, options);
  softenEdges(out || canvas, (options.edgeGradation ?? 55) / 100);
  return out || canvas;
}

// Smart Auto-Trim: trims transparent margins OR uniform solid/colored margins of any color
export async function autoTrimDataURL(dataURL, mode = 'transparent', padBottom = true) {
  const img = await loadImage(dataURL);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width;
  c.height = img.naturalHeight || img.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);

  const w = c.width;
  const h = c.height;
  const d = ctx.getImageData(0, 0, w, h).data;

  let hasTransparency = false;
  for (let i = 3; i < d.length; i += 16) {
    if (d[i] < 200) {
      hasTransparency = true;
      break;
    }
  }

  if (mode === 'transparent' && hasTransparency) {
    removeSmallAlphaIslands(c, 0.0009);
  }

  const freshD = ctx.getImageData(0, 0, w, h).data;
  const useAlpha = mode === 'transparent' && hasTransparency;
  const borderPalette = !useAlpha ? detectSmartBgPalette(freshD, w, h).palette : null;

  const isFG = (x, y) => {
    const i = (y * w + x) * 4;
    if (useAlpha) return freshD[i + 3] > 24;
    if (freshD[i + 3] <= 24) return false;
    let minDist = 999;
    for (let k = 0; k < borderPalette.length; k++) {
      const dist = perceptualColorDist(
        freshD[i],
        freshD[i + 1],
        freshD[i + 2],
        borderPalette[k][0],
        borderPalette[k][1],
        borderPalette[k][2]
      );
      if (dist < minDist) minDist = dist;
    }
    return minDist > 22;
  };

  let minX = w, maxX = 0, minY = h, maxY = 0;
  for (let y = 0; y < h; y++) {
    let rowCount = 0;
    let rMin = w, rMax = 0;
    for (let x = 0; x < w; x++) {
      if (isFG(x, y)) {
        rowCount++;
        if (x < rMin) rMin = x;
        if (x > rMax) rMax = x;
      }
    }
    if (rowCount >= 1) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (rMin < minX) minX = rMin;
      if (rMax > maxX) maxX = rMax;
    }
  }

  if (maxX <= minX || maxY <= minY || maxX - minX < 6 || maxY - minY < 6) {
    return c.toDataURL('image/png');
  }

  const pad = 4;
  const tx = Math.max(0, minX - pad);
  const ty = Math.max(0, minY - pad);
  const tw = Math.min(w - tx, maxX - minX + 1 + pad * 2);
  const th = padBottom
    ? Math.min(h - ty, maxY - ty + 1 + pad)
    : Math.min(h - ty, maxY - ty + 1);

  const out = document.createElement('canvas');
  out.width = tw;
  out.height = th;
  out.getContext('2d').drawImage(c, tx, ty, tw, th, 0, 0, tw, th);
  return out.toDataURL('image/png');
}


/**
 * Вписывает обрезанный логотип в квадрат 1:1: сторона квадрата равна большей стороне содержимого,
 * по меньшей стороне добавляются прозрачные поля (дополнительный отступ margin по умолчанию 0).
 */
export async function fitSquareDataURL(dataURL, margin = 0) {
  const img = await loadImage(dataURL);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const inner = Math.max(w, h);
  const side = Math.round(inner / (1 - margin * 2));
  const c = document.createElement('canvas');
  c.width = side;
  c.height = side;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, Math.round((side - w) / 2), Math.round((side - h) / 2), w, h);
  return c.toDataURL('image/png');
}

export async function processLogoLocalFile(
  fileOrUrl,
  {
    action = 'bg_trim', // 'bg_trim' | 'trim_only' | 'bg_only'
    tolerance = 38,
    edgeGradation = 55,
    cleanLetterHoles = true,
    targetHex = null,
  } = {}
) {
  const url = typeof fileOrUrl === 'string' ? fileOrUrl : URL.createObjectURL(fileOrUrl);
  const revoke = typeof fileOrUrl !== 'string';
  try {
    const img = await loadImage(url);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);

    if (action === 'trim_only') {
      return await autoTrimDataURL(c.toDataURL('image/png'), 'auto', true);
    }

    smartRemoveBgCanvas(c, {
      tolerance,
      edgeGradation,
      cleanLetterHoles,
      targetHex,
    });
    softenEdges(c, edgeGradation / 100);

    const cutUrl = c.toDataURL('image/png');
    if (action === 'bg_only') {
      return cutUrl;
    }
    return await fitSquareDataURL(await autoTrimDataURL(cutUrl, 'transparent', true));
  } finally {
    if (revoke) URL.revokeObjectURL(url);
  }
}

export async function browserRemoveBgFile(file, opts = {}) {
  return processLogoLocalFile(file, { action: 'bg_trim', ...opts });
}

export async function standardizePortrait(
  dataURL,
  {
    removeBg = true,
    autoBustCrop = true,
    bgTolerance = 38,
    edgeGradation = 50,
    isCutout = false, // на входе уже вырезка с прозрачным фоном: ищем человека по альфе, фон не красим
    detectUrl = null, // вырезка (PNG с альфой) только для поиска головы и плеч, пиксели берутся из dataURL
  } = {}
) {
  const img = await loadImage(dataURL);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width;
  c.height = img.naturalHeight || img.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, c.width, c.height);

  if (removeBg) {
    ensureTransparentCanvas(c, {
      tolerance: bgTolerance,
      edgeGradation,
      cleanLetterHoles: false,
    });
  }

  if (!autoBustCrop) {
    return c.toDataURL('image/png');
  }

  const w = c.width;
  const h = c.height;
  let d = ctx.getImageData(0, 0, w, h).data;
  const origPalette = isCutout
    ? { palette: [[255, 255, 255]], alreadyTransparent: true }
    : detectSmartBgPalette(d, w, h);
  let det = origPalette;
  if (detectUrl) {
    const dimg = await loadImage(detectUrl);
    const dc = document.createElement('canvas');
    dc.width = w;
    dc.height = h;
    dc.getContext('2d').drawImage(dimg, 0, 0, w, h);
    d = dc.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    det = { ...detectSmartBgPalette(d, w, h), alreadyTransparent: true };
  }
  const hasAlphaBg = det.alreadyTransparent;

  const rowMinX = new Int32Array(h).fill(w);
  const rowMaxX = new Int32Array(h).fill(-1);
  let topY = -1;
  let bottomY = -1;

  for (let y = 0; y < h; y++) {
    let count = 0;
    let rMin = w;
    let rMax = -1;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let isFg = false;
      if (hasAlphaBg) {
        isFg = d[i + 3] > 36;
      } else if (d[i + 3] > 36) {
        const p = det.palette[0];
        isFg = perceptualColorDist(d[i], d[i + 1], d[i + 2], p[0], p[1], p[2]) > 24;
      }
      if (isFg) {
        count++;
        if (x < rMin) rMin = x;
        if (x > rMax) rMax = x;
      }
    }
    if (count >= 3 && rMax >= rMin) {
      rowMinX[y] = rMin;
      rowMaxX[y] = rMax;
      if (topY === -1) topY = y;
      bottomY = y;
    }
  }

  if (topY === -1 || bottomY - topY < 32) {
    return c.toDataURL('image/png');
  }

  const subjH = bottomY - topY + 1;
  const widths = new Int32Array(h);
  for (let y = topY; y <= bottomY; y++) {
    widths[y] = rowMaxX[y] >= rowMinX[y] ? rowMaxX[y] - rowMinX[y] + 1 : 0;
  }

  let peakHeadW = 0;
  const earlyLimit = Math.min(bottomY, topY + Math.max(24, Math.round(subjH * 0.25)));
  for (let y = topY; y <= earlyLimit; y++) {
    if (widths[y] > peakHeadW) {
      if (peakHeadW > w * 0.08 && widths[y] > peakHeadW * 1.42) break;
      peakHeadW = widths[y];
    }
  }

  let sumHeadW = 0;
  let sumCenterX = 0;
  let cntHead = 0;
  const headBottomSearchEnd = Math.min(bottomY, topY + Math.round(peakHeadW * 1.45));
  for (let y = topY + 4; y <= headBottomSearchEnd; y++) {
    if (widths[y] >= peakHeadW * 0.65 && widths[y] <= peakHeadW * 1.15) {
      sumHeadW += widths[y];
      sumCenterX += (rowMinX[y] + rowMaxX[y]) / 2;
      cntHead++;
    }
  }

  const headWidth = cntHead > 0 ? sumHeadW / cntHead : peakHeadW || w * 0.28;
  const headCenterX = cntHead > 0 ? sumCenterX / cntHead : w / 2;

  // Кадр строится от головы: голова по центру по горизонтали, сверху небольшой отступ.
  // Масштаб задают плечи: ширина кадра ≈ 75% ширины плеч, но в пределах 1.8..2.2 измеренной ширины головы,
  // чтобы грудь не занимала слишком много места, а раскинутые руки не уменьшали голову.
  let shoulderW = 0;
  const sy0 = Math.min(bottomY, topY + Math.round(headWidth * 1.7));
  const sy1 = Math.min(bottomY, topY + Math.round(headWidth * 2.4));
  for (let y = sy0; y <= sy1; y++) if (widths[y] > shoulderW) shoulderW = widths[y];
  if (!shoulderW) shoulderW = headWidth * 2.6;
  const S = Math.max(headWidth * 1.8, Math.min(shoulderW * 0.75, headWidth * 2.2));

  const OUT = 1024;
  const left = headCenterX - S / 2;
  const top = topY - S * 0.09;

  const out = document.createElement('canvas');
  out.width = OUT;
  out.height = OUT;
  const octx = out.getContext('2d');
  if (!origPalette.alreadyTransparent && origPalette.palette[0]) {
    const p = origPalette.palette[0];
    octx.fillStyle = `rgb(${p[0]},${p[1]},${p[2]})`; // края кадра за пределами фото заливаем цветом фона
    octx.fillRect(0, 0, OUT, OUT);
  }
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';

  // часть кадра может выходить за границы исходного фото
  const k = OUT / S;
  const sx = Math.max(0, left);
  const sy = Math.max(0, top);
  const ex = Math.min(w, left + S);
  const ey = Math.min(h, top + S);
  if (ex > sx && ey > sy) {
    octx.drawImage(c, sx, sy, ex - sx, ey - sy, (sx - left) * k, (sy - top) * k, (ex - sx) * k, (ey - sy) * k);
  }
  return out.toDataURL('image/png');
}

export const standardizePlayerPortrait = standardizePortrait;

export async function createDemoShowcasePair(kind = 'logo') {
  const beforeUrl = await renderDemoSource(kind);

  if (kind === 'logo') {
    // без обрезки: «после» совпадает с «до» по кадру, на слайдере видно, как уходит фон
    const afterUrl = await processLogoLocalFile(beforeUrl, {
      action: 'bg_only',
      tolerance: 40,
      edgeGradation: 60,
      cleanLetterHoles: true,
    });
    return { beforeUrl, afterUrl };
  }

  const afterUrl = await standardizePortrait(beforeUrl, {
    removeBg: true,
    autoBustCrop: true,
    bgTolerance: 40,
  });
  return { beforeUrl, afterUrl };
}

export async function createDemoFile(kind = 'logo') {
  if (kind === 'portrait') {
    // Демо-портрет: готовое фото из public/demo
    const res = await fetch(`${import.meta.env.BASE_URL}demo/portrait.webp`);
    const blob = await res.blob();
    return new File([blob], 'demo-portrait.webp', { type: 'image/webp' });
  }
  const { beforeUrl } = await createDemoShowcasePair(kind);
  const res = await fetch(beforeUrl);
  const blob = await res.blob();
  return new File([blob], 'demo-wordmark-apdo.png', { type: 'image/png' });
}
