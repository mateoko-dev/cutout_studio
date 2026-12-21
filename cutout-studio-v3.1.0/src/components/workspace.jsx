import React, { useRef } from 'react';
import { ImagePlus, Sparkles, Download, FlaskConical, Trash2 } from 'lucide-react';
import QueueCard from './QueueCard';

// Общая раскладка обеих вкладок (логотипы и портреты): одинаковые дропзона, очередь и кнопки.

export function UploadCard({
  t,
  accept = '.png,.jpg,.jpeg,.webp',
  onAddFiles,
  primaryLabel,
  onPrimary,
  primaryDisabled,
  children,
}) {
  const inputRef = useRef(null);
  return (
    <div className="bg-surface border border-border rounded-card p-3.5 flex flex-col gap-2.5">
      <div
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          e.currentTarget.classList.add('border-accent', 'bg-accent-soft');
        }}
        onDragLeave={(e) => e.currentTarget.classList.remove('border-accent', 'bg-accent-soft')}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.classList.remove('border-accent', 'bg-accent-soft');
          if (e.dataTransfer.files?.length) onAddFiles([...e.dataTransfer.files]);
        }}
        className="group h-[76px] border border-dashed border-border-hi rounded-control px-4 cursor-pointer bg-surface-2/60 hover:border-accent hover:bg-accent-soft transition-ui flex items-center gap-3.5"
      >
        <span className="w-10 h-10 rounded-control bg-surface-3 group-hover:bg-accent group-hover:text-white text-txt-dim flex items-center justify-center shrink-0 transition-ui">
          <ImagePlus size={20} />
        </span>
        <div className="min-w-0 leading-snug">
          <div className="text-[13px] font-semibold text-txt-strong">{t.dropClick}</div>
          <div className="text-[11.5px] text-txt-dim">{t.dropOrDrag}</div>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onAddFiles([...e.target.files]);
          e.target.value = '';
        }}
      />

      <button
        type="button"
        onClick={onPrimary}
        disabled={primaryDisabled}
        className="w-full h-11 px-4 rounded-control bg-accent hover:bg-accent-hover text-white text-[13px] font-semibold flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.99] transition-ui"
      >
        <Sparkles size={16} />
        <span>{primaryLabel}</span>
      </button>

      {children}
    </div>
  );
}

export function QueuePanel({
  t,
  items,
  demoLabel,
  kind = 'logo',
  onLoadDemo,
  onDownloadAll,
  onClearAll,
  cardProps,
}) {
  const hasItems = items.length > 0;
  const hasDone = items.some((i) => i.status === 'done');
  return (
    <div className="bg-surface border border-border rounded-card p-4 lg:h-full min-h-[360px] lg:min-h-0 flex flex-col overflow-hidden">
      <div className="shrink-0 flex items-center justify-between gap-3 mb-3">
        <div className="text-[13px] font-semibold text-txt-strong tabular-nums">
          {t.queueTitle} — {items.length} {t.filesCount}
        </div>
        <div className="flex items-center gap-2">
          {hasDone && (
            <button
              type="button"
              onClick={onDownloadAll}
              className="h-9 px-3.5 rounded-control bg-surface-2 border border-border-hi text-[12px] font-semibold text-txt-strong hover:border-accent flex items-center gap-1.5 transition-ui"
            >
              <Download size={14} />
              <span>{t.downloadZipBtn}</span>
            </button>
          )}
          {hasItems && (
            <button
              type="button"
              onClick={onLoadDemo}
              title={demoLabel}
              aria-label={demoLabel}
              className="h-9 px-2.5 rounded-control border border-transparent text-[12px] text-txt-faint hover:text-txt-strong hover:bg-surface-2 flex items-center gap-1.5 transition-ui"
            >
              <FlaskConical size={13} />
              <span>{t.demoShort}</span>
            </button>
          )}
          {hasItems && (
            <button
              type="button"
              onClick={onClearAll}
              className="h-9 px-3 rounded-control bg-surface-2 border border-border text-[12px] text-txt-dim hover:text-txt-strong flex items-center gap-1.5 transition-ui"
            >
              <Trash2 size={13} />
              <span>{t.clearQueueBtn}</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pr-1">
        {!hasItems ? (
          <div className="h-full min-h-[340px] rounded-card border border-dashed border-border-hi bg-surface-2/50 flex items-center justify-center p-6">
            <div className="w-full max-w-[460px] space-y-3.5 text-left">
              <h3 className="text-[16px] font-semibold text-txt-strong">{t.emptyQueueTitle}</h3>
              <p className="text-[13px] text-txt-dim leading-relaxed">{kind === 'portrait' ? t.emptyPortraitDesc : t.emptyQueueDesc}</p>
              <div className="space-y-1.5 p-3.5 rounded-control bg-surface border border-border text-[12px] text-txt-dim">
                <div>{t.emptyStep1}</div>
                <div>{kind === 'portrait' ? t.emptyPortraitStep2 : t.emptyStep2}</div>
                <div>{t.emptyStep3}</div>
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onLoadDemo}
                  className="h-10 px-4 rounded-control bg-accent hover:bg-accent-hover text-white text-[13px] font-semibold flex items-center gap-2 transition-ui"
                >
                  <FlaskConical size={14} />
                  <span>{demoLabel}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-3 content-start">
            {items.map((item) => (
              <QueueCard key={item.id} t={t} item={item} {...cardProps} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
