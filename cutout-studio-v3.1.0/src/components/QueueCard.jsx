import React, { useEffect, useState } from 'react';
import { Download, Edit3, Play, RotateCcw, Trash2, Pencil, Eye } from 'lucide-react';

export default function QueueCard({
  t,
  item,
  onProcess,
  onTryGemini,
  onEdit,
  onRename,
  onDownload,
  onRemove,
}) {
  const [origSrc, setOrigSrc] = useState('');
  const [resultBlob, setResultBlob] = useState('');
  const [holdOriginal, setHoldOriginal] = useState(false);

  const extMatch = item.name.match(/\.[^.]+$/)?.[0] || '.png';
  const baseFromProp = item.name.replace(/\.[^.]+$/, '');
  const [draftName, setDraftName] = useState(baseFromProp);

  useEffect(() => {
    setDraftName(item.name.replace(/\.[^.]+$/, ''));
  }, [item.name]);

  useEffect(() => {
    if (item.file) {
      const url = URL.createObjectURL(item.file);
      setOrigSrc(url);
      return () => URL.revokeObjectURL(url);
    }
  }, [item.file]);

  // Готовый результат хранится как data URL (тяжёлый для DOM и drag-and-drop); для показа и перетаскивания делаем blob-ссылку
  useEffect(() => {
    if (!item.result) {
      setResultBlob('');
      return undefined;
    }
    let url = '';
    let cancelled = false;
    fetch(item.result)
      .then((r) => r.blob())
      .then((b) => {
        if (cancelled) return;
        url = URL.createObjectURL(b);
        setResultBlob(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [item.result]);

  // Перетаскивание готового изображения на рабочий стол / в другие приложения: отдаём как файл PNG, превью маленькое
  const onResultDragStart = (e) => {
    if (!resultBlob || holdOriginal) return;
    const base = item.name.replace(/\.[^.]+$/, '').trim() || 'cutout';
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('DownloadURL', `image/png:${base}.png:${resultBlob}`);
    const ghost = document.createElement('div');
    ghost.style.cssText = 'position:fixed;top:-200px;left:-200px;width:88px;height:88px;border-radius:8px;overflow:hidden;background:#222';
    const gi = document.createElement('img');
    gi.src = resultBlob;
    gi.style.cssText = 'width:88px;height:88px;object-fit:contain';
    ghost.appendChild(gi);
    document.body.appendChild(ghost);
    e.dataTransfer.setDragImage(ghost, 44, 44);
    setTimeout(() => ghost.remove(), 0);
  };

  const commitRename = () => {
    const trimmed = draftName.trim();
    if (!trimmed) {
      setDraftName(baseFromProp);
      return;
    }
    const nextFullName = `${trimmed}${extMatch}`;
    if (nextFullName !== item.name && onRename) {
      onRename(item.id, nextFullName);
    }
  };

  const statusMap = {
    pending: { label: t.statusPending, dot: 'bg-txt-faint' },
    processing: { label: t.statusProcessing, dot: 'bg-warning animate-pulse' },
    done: { label: t.statusDone, dot: 'bg-success' },
    error: { label: t.statusError, dot: 'bg-error' },
  };
  const st = statusMap[item.status] || statusMap.pending;
  const displaySrc = holdOriginal && origSrc ? origSrc : resultBlob || item.result || origSrc;

  return (
    <div
      className={`bg-surface-2/60 border rounded-control overflow-hidden flex flex-col transition-ui ${
        item.status === 'done'
          ? 'border-border-hi'
          : item.status === 'error'
          ? 'border-accent/60'
          : 'border-border hover:border-border-hi'
      }`}
    >
      <div className="w-full aspect-square checker-bg flex items-center justify-center overflow-hidden p-2 relative group">
        {displaySrc && (
          <img
            src={displaySrc}
            alt={item.name}
            draggable={item.status === 'done' && Boolean(resultBlob)}
            onDragStart={onResultDragStart}
            className="max-w-full max-h-full object-contain select-none"
          />
        )}

        {item.status === 'done' && origSrc && (
          <button
            type="button"
            onMouseDown={() => setHoldOriginal(true)}
            onMouseUp={() => setHoldOriginal(false)}
            onMouseLeave={() => setHoldOriginal(false)}
            onTouchStart={() => setHoldOriginal(true)}
            onTouchEnd={() => setHoldOriginal(false)}
            title={t.holdBeforeBtn}
            className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-pill bg-black/75 border border-white/20 text-[10px] font-medium text-white opacity-0 group-hover:opacity-100 focus:opacity-100 flex items-center gap-1 transition-ui"
          >
            <Eye size={10} />
            <span>{t.holdBeforeBtn}</span>
          </button>
        )}
      </div>

      <div className="p-2.5 flex flex-col gap-1.5 flex-1 bg-surface">
        {/* Editable file name */}
        <div className="relative group/rename flex items-center">
          <input
            type="text"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
              else if (e.key === 'Escape') {
                setDraftName(baseFromProp);
                e.currentTarget.blur();
              }
            }}
            aria-label="File name"
            className="w-full h-7 pl-1.5 pr-5 rounded bg-transparent hover:bg-surface-2 focus:bg-surface-2 border border-transparent hover:border-border focus:border-accent text-[12px] font-medium text-txt-strong truncate focus:outline-none transition-ui"
          />
          <Pencil
            size={11}
            className="pointer-events-none absolute right-1.5 text-txt-faint opacity-0 group-hover/rename:opacity-80 transition-ui"
          />
        </div>

        {/* Status */}
        <div className="flex items-center gap-1.5 px-1 text-[11px] text-txt-dim">
          <span className={`w-2 h-2 rounded-pill shrink-0 ${st.dot}`} />
          <span className="truncate" title={item.errorMsg || st.label}>
            {item.errorMsg || st.label}
          </span>
        </div>

        {/* Actions */}
        <div className="mt-auto pt-1 flex flex-col gap-1.5">
          {item.status === 'done' && item.hintGemini && onTryGemini && (
            <button
              type="button"
              onClick={() => onTryGemini(item.id)}
              title={t.geminiHintTip}
              className="w-full px-2 py-1.5 rounded-[8px] bg-surface-2 border border-border text-[10.5px] leading-snug text-txt-dim hover:border-border-hi hover:text-txt-strong text-left transition-ui"
            >
              {t.geminiHint}
            </button>
          )}

          {item.status === 'done' && (
            <button
              type="button"
              onClick={() => onDownload(item)}
              className="w-full h-7 px-2 rounded-[8px] bg-accent hover:bg-accent-hover text-white font-semibold text-[11px] flex items-center justify-center gap-1 transition-ui"
            >
              <Download size={12} />
              <span>PNG</span>
            </button>
          )}

          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => onProcess(item.id)}
              disabled={item.status === 'processing'}
              title={item.status === 'done' ? t.reprocessTip : t.processTip}
              aria-label={item.status === 'done' ? t.reprocessTip : t.processTip}
              className="h-7 rounded-[8px] bg-surface-2 border border-border text-txt-dim flex items-center justify-center hover:border-border-hi hover:text-txt-strong disabled:opacity-40 transition-ui"
            >
              {item.status === 'done' ? <RotateCcw size={12} /> : <Play size={12} />}
            </button>

            <button
              type="button"
              onClick={() => onEdit(item)}
              disabled={item.status === 'processing'}
              title={t.editTip}
              aria-label={t.editTip}
              className="h-7 rounded-[8px] bg-surface-2 border border-border text-txt-dim flex items-center justify-center hover:border-border-hi hover:text-txt-strong disabled:opacity-40 transition-ui"
            >
              <Edit3 size={12} />
            </button>

            <button
              type="button"
              onClick={() => onRemove(item.id)}
              disabled={item.status === 'processing'}
              title={t.removeTip}
              aria-label={t.removeTip}
              className="h-7 rounded-[8px] bg-surface-2 border border-border text-txt-dim flex items-center justify-center hover:border-accent hover:text-accent-txt disabled:opacity-40 transition-ui"
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
