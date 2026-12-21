import React, { useEffect, useRef, useState } from 'react';
import { ChevronsLeftRight } from 'lucide-react';
import { createDemoShowcasePair } from '../utils/imageProcessing';

// Короткие подписи: «Після · Прозорий PNG» -> «Після»
const shortTag = (s) => String(s || '').split(' · ')[0];

export default function BeforeAfterInline({ t, kind = 'logo' }) {
  const [pair, setPair] = useState(null);
  const [split, setSplit] = useState(6);
  const touched = useRef(false);

  useEffect(() => {
    let active = true;
    touched.current = false;
    setPair(null);
    setSplit(6);
    createDemoShowcasePair(kind).then((res) => {
      if (active) setPair(res);
    });
    return () => {
      active = false;
    };
  }, [kind]);

  // Вступная анимация: разделитель плавно «выезжает» к центру, пока пользователь его не тронул
  useEffect(() => {
    if (!pair) return undefined;
    let raf;
    const start = performance.now();
    const from = 6;
    const to = 50;
    const dur = 1100;
    const tick = (now) => {
      if (touched.current) return;
      const k = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      setSplit(from + (to - from) * eased);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [pair]);

  return (
    <div className="relative w-full aspect-[3/2] rounded-card border border-border-hi overflow-hidden select-none shadow-xl bg-[length:16px_16px] bg-[repeating-conic-gradient(#d9d9d9_0%_25%,#f6f6f6_0%_50%)]">
      {!pair && (
        <div className="absolute inset-0 animate-pulse bg-surface-2/60" aria-hidden />
      )}
      {pair && (
        <div className="absolute inset-0 fade-up">
          {/* ПОСЛЕ: прозрачный PNG */}
          <img
            src={pair.afterUrl}
            alt="After cutout"
            decoding="async"
            className="absolute inset-0 w-full h-full object-contain p-3 pointer-events-none drop-shadow-[0_6px_14px_rgba(0,0,0,0.22)]"
          />

          {/* ДО: левая часть до разделителя */}
          <div style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} className="absolute inset-0 bg-surface-2">
            <img
              src={pair.beforeUrl}
              alt="Before source"
              decoding="async"
              className="w-full h-full object-cover pointer-events-none"
            />
          </div>

          {/* Разделитель */}
          <div
            style={{ left: `${split}%` }}
            className="pointer-events-none absolute inset-y-0 -translate-x-1/2 w-px bg-white/90 shadow-[0_0_10px_rgba(0,0,0,0.55)]"
          >
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-pill bg-white text-neutral-900 flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.45)] ring-4 ring-black/10">
              <ChevronsLeftRight size={16} />
            </div>
          </div>

          <span className="pointer-events-none absolute top-3 left-3 px-2.5 h-6 inline-flex items-center rounded-pill bg-black/55 backdrop-blur text-white text-[11px] font-medium">
            {shortTag(t.showcaseBeforeTag)}
          </span>
          <span className="pointer-events-none absolute top-3 right-3 px-2.5 h-6 inline-flex items-center rounded-pill bg-accent text-white text-[11px] font-medium shadow">
            {shortTag(t.showcaseAfterTag)}
          </span>

          <input
            type="range"
            min="3"
            max="97"
            step="0.1"
            value={split}
            onPointerDown={() => {
              touched.current = true;
            }}
            onChange={(e) => {
              touched.current = true;
              setSplit(Number(e.target.value));
            }}
            aria-label={t.showcaseSliderAria}
            className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize m-0"
          />
        </div>
      )}
    </div>
  );
}
