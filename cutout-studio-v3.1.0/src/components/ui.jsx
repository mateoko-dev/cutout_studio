import React from 'react';
import { ChevronDown } from 'lucide-react';

// Сегментный переключатель со «скользящей» подсветкой
export function Segmented({ options, value, onChange, disabled = false }) {
  const idx = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div
      role="radiogroup"
      className={`relative grid p-1 rounded-control bg-surface-2 border border-border ${
        disabled ? 'opacity-50 pointer-events-none' : ''
      }`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute top-1 bottom-1 left-1 rounded-[8px] bg-accent shadow-sm transition-transform duration-300 ease-[cubic-bezier(.4,0,.2,1)]"
        style={{
          width: `calc((100% - 0.5rem) / ${options.length})`,
          transform: `translateX(${idx * 100}%)`,
        }}
      />
      {options.map((o) => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.id)}
            className={`relative z-10 h-8 px-2 rounded-[8px] text-[12px] font-medium truncate transition-colors duration-200 ${
              active ? 'text-white' : 'text-txt-dim hover:text-txt-strong'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// Переключатель-«тумблер» вместо чекбокса
export function Switch({ checked, onChange, label, hint }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-3 text-left group"
    >
      <span className="min-w-0">
        <span className="block text-[12.5px] font-medium text-txt-strong leading-tight">{label}</span>
        {hint && <span className="block text-[11px] text-txt-faint leading-snug mt-0.5">{hint}</span>}
      </span>
      <span
        className={`relative shrink-0 w-9 h-5 rounded-pill transition-colors duration-300 ${
          checked ? 'bg-accent' : 'bg-surface-3 group-hover:bg-border-hi'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-pill bg-white shadow transition-transform duration-300 ease-[cubic-bezier(.4,0,.2,1)] ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}

// Раскрывающийся блок с плавной анимацией высоты
export function Accordion({ title, summary, open, onToggle, children }) {
  return (
    <div className="rounded-control border border-border bg-surface-2/50 overflow-hidden">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="w-full h-10 px-3 flex items-center justify-between gap-2 text-left hover:bg-surface-2 transition-ui"
      >
        <span className="text-[12.5px] font-medium text-txt-strong">{title}</span>
        <span className="flex items-center gap-2 text-[11px] text-txt-faint tabular-nums">
          <span className={`transition-opacity duration-200 ${open ? 'opacity-0' : 'opacity-100'}`}>
            {summary}
          </span>
          <ChevronDown
            size={14}
            className={`transition-transform duration-300 ease-[cubic-bezier(.4,0,.2,1)] ${
              open ? 'rotate-180 text-txt-strong' : ''
            }`}
          />
        </span>
      </button>
      <div className="acc" data-open={open}>
        <div className="acc-inner">
          <div className="px-3 pb-3 pt-1 space-y-3">{children}</div>
        </div>
      </div>
    </div>
  );
}
