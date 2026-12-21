import React, { useRef, useState } from 'react';
import {
  ImagePlus,
  Sparkles,
  Crop,
  Scissors,
  Download,
  FlaskConical,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import QueueCard from './QueueCard';
import { Segmented, Switch, Accordion } from './ui';
import BeforeAfterInline from './BeforeAfterInline';

export default function LogoTab({
  t,
  items,
  bgMode,
  setBgMode,
  customBgHex,
  setCustomBgHex,
  bgTolerance,
  setBgTolerance,
  edgeGradation,
  setEdgeGradation,
  cleanLetterHoles,
  setCleanLetterHoles,
  useGeminiLogo,
  setUseGeminiLogo,
  localEngine,
  setLocalEngine,
  geminiModelName,
  logoPrompt,
  setLogoPrompt,
  onResetLogoPrompt,
  onTryGemini,
  onAddFiles,
  onRunLogoBatch,
  onProcessOne,
  onEdit,
  onRename,
  onDownloadOne,
  onDownloadAll,
  onRemove,
  onClearAll,
  onLoadDemo,
  onOpenShowcase,
}) {
  const inputRef = useRef(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);

  const hasItems = items.length > 0;
  const hasDone = items.some((i) => i.status === 'done');
  const isBusy = items.some((i) => i.status === 'processing');

  const handleDrop = (e) => {
    e.preventDefault();
    e.currentTarget.classList.remove('border-accent', 'bg-accent-soft');
    if (e.dataTransfer.files?.length) {
      onAddFiles([...e.dataTransfer.files]);
    }
  };

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[364px_1fr] gap-4 lg:h-full">
      {/* LEFT COLUMN: компактно, без прокрутки */}
      <div className="flex flex-col gap-3 lg:h-full min-h-0 lg:overflow-y-auto no-scrollbar">
        {/* ЗАГРУЗКА + ГЛАВНОЕ ДЕЙСТВИЕ */}
        <div className="bg-surface border border-border rounded-card p-3.5 flex flex-col gap-2.5">
          <div
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              e.currentTarget.classList.add('border-accent', 'bg-accent-soft');
            }}
            onDragLeave={(e) => {
              e.currentTarget.classList.remove('border-accent', 'bg-accent-soft');
            }}
            onDrop={handleDrop}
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
            accept=".png,.jpg,.jpeg,.webp,.svg"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) onAddFiles([...e.target.files]);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => onRunLogoBatch('bg_trim')}
            disabled={!hasItems || isBusy}
            className="w-full h-11 px-4 rounded-control bg-accent hover:bg-accent-hover text-white text-[13px] font-semibold flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.99] transition-ui"
          >
            <Sparkles size={16} />
            <span>{t.mainLogoActionBtn}</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onRunLogoBatch('trim_only')}
              disabled={!hasItems || isBusy}
              className="h-9 px-3 rounded-control bg-surface-2 border border-border text-[12px] font-medium text-txt-dim hover:text-txt-strong hover:border-border-hi disabled:opacity-40 flex items-center justify-center gap-1.5 transition-ui"
            >
              <Crop size={14} />
              <span>{t.trimMarginsBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => onRunLogoBatch('bg_only')}
              disabled={!hasItems || isBusy}
              className="h-9 px-3 rounded-control bg-surface-2 border border-border text-[12px] font-medium text-txt-dim hover:text-txt-strong hover:border-border-hi disabled:opacity-40 flex items-center justify-center gap-1.5 transition-ui"
            >
              <Scissors size={14} />
              <span>{t.removeBgOnlyBtn}</span>
            </button>
          </div>
        </div>

        {/* НАСТРОЙКИ: главное видно сразу, остальное в раскрывашке (раскрывается вниз, ничего не сдвигая выше) */}
        <div className="bg-surface border border-border rounded-card p-3.5 flex flex-col gap-3">
          <div className="space-y-2">
            <div className="text-[12px] font-semibold text-txt-strong">{t.cutEngineTitle}</div>
            <Segmented
              disabled={useGeminiLogo}
              value={localEngine}
              onChange={setLocalEngine}
              options={[
                { id: 'auto', label: t.engineAuto },
                { id: 'classic', label: t.engineClassic },
                { id: 'ai', label: t.engineAi },
              ]}
            />
            <p key={`${localEngine}-${useGeminiLogo}`} className="fade-up text-[11px] text-txt-faint leading-snug min-h-[30px]">
              {useGeminiLogo
                ? t.engineHintGemini.replace('{model}', geminiModelName || 'Gemini')
                : localEngine === 'auto'
                ? t.engineHintAuto
                : localEngine === 'classic'
                ? t.engineHintClassic
                : t.engineHintAi}
            </p>
          </div>

          <Switch
            checked={useGeminiLogo}
            onChange={setUseGeminiLogo}
            label={t.useAiLogoLabel}
            hint={t.useAiLogoShort}
          />

          {!useGeminiLogo && localEngine === 'classic' && (
          <Accordion
            title={t.advancedTitle}
            summary={`${bgTolerance} · ${edgeGradation}%`}
            open={advancedOpen}
            onToggle={() => setAdvancedOpen((v) => !v)}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11.5px] font-medium text-txt-dim shrink-0">{t.bgDetectLabel}</span>
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-[168px]">
                  <Segmented
                    value={bgMode}
                    onChange={setBgMode}
                    options={[
                      { id: 'auto', label: t.bgAutoShort },
                      { id: 'custom', label: t.bgCustomMode },
                    ]}
                  />
                </div>
                {bgMode === 'custom' && (
                  <input
                    type="color"
                    value={customBgHex}
                    onChange={(e) => setCustomBgHex(e.target.value)}
                    aria-label={t.bgCustomMode}
                    className="fade-up w-9 h-9 p-0.5 rounded-control border border-border-hi bg-surface-2 cursor-pointer shrink-0"
                  />
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11.5px]">
                <span className="text-txt-dim truncate">
                  {t.bgToleranceLabel}{' '}
                  <span className="font-semibold tabular-nums text-txt-strong">{bgTolerance}</span>
                </span>
                <div className="flex gap-1 shrink-0">
                  {[
                    [22, t.gradSoft],
                    [38, t.gradBalanced],
                    [62, t.gradStrong],
                  ].map(([val, tag]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setBgTolerance(val)}
                      className={`px-2 h-5 rounded-md text-[10px] font-medium transition-ui ${
                        Math.abs(bgTolerance - val) <= 3
                          ? 'bg-accent text-white'
                          : 'bg-surface-3 text-txt-dim hover:text-txt-strong'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="range"
                min="5"
                max="95"
                value={bgTolerance}
                onChange={(e) => setBgTolerance(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="text-txt-dim">{t.edgeGradationLabel}</span>
                <span className="font-semibold tabular-nums text-txt-strong">{edgeGradation}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={edgeGradation}
                onChange={(e) => setEdgeGradation(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <Switch checked={cleanLetterHoles} onChange={setCleanLetterHoles} label={t.cleanLettersLabel} />
          </Accordion>
          )}

          {useGeminiLogo && (
            <Accordion
              title={t.promptTitle}
              summary={geminiModelName}
              open={promptOpen}
              onToggle={() => setPromptOpen((v) => !v)}
            >
              <textarea
                value={logoPrompt}
                onChange={(e) => setLogoPrompt(e.target.value)}
                rows={6}
                spellCheck={false}
                className="w-full max-h-[220px] p-2.5 bg-surface-2 border border-border-hi rounded-control text-[11.5px] leading-relaxed text-txt-strong focus:outline-none focus:border-accent resize-y"
              />
              <button
                type="button"
                onClick={onResetLogoPrompt}
                className="text-[11px] text-txt-dim hover:text-accent-txt flex items-center gap-1 transition-ui"
              >
                <RotateCcw size={11} />
                <span>{t.resetPromptBtn}</span>
              </button>
            </Accordion>
          )}
        </div>
      </div>

      {/* RIGHT COLUMN: QUEUE */}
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
                title={t.tryDemoLogoBtn}
                aria-label={t.tryDemoLogoBtn}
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
          {items.length === 0 ? (
            <div className="h-full min-h-[340px] rounded-card border border-dashed border-border-hi bg-surface-2/50 flex items-center justify-center p-6">
              <div className="w-full max-w-[820px] grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                <div className="space-y-3.5 text-left">
                  <h3 className="text-[16px] font-semibold text-txt-strong">
                    {t.emptyQueueTitle}
                  </h3>
                  <p className="text-[13px] text-txt-dim leading-relaxed">
                    {t.emptyQueueDesc}
                  </p>
                  <div className="space-y-1.5 p-3.5 rounded-control bg-surface border border-border text-[12px] text-txt-dim">
                    <div>{t.emptyStep1}</div>
                    <div>{t.emptyStep2}</div>
                    <div>{t.emptyStep3}</div>
                  </div>
                  <div className="flex items-center gap-2.5 pt-1 flex-wrap">
                    <button
                      type="button"
                      onClick={onLoadDemo}
                      className="h-10 px-4 rounded-control bg-accent hover:bg-accent-hover text-white text-[13px] font-semibold flex items-center gap-2 transition-ui"
                    >
                      <FlaskConical size={14} />
                      <span>{t.tryDemoLogoBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenShowcase}
                      className="h-10 px-3.5 rounded-control bg-surface border border-border-hi text-[13px] font-medium text-txt hover:text-txt-strong transition-ui"
                    >
                      {t.openShowcaseBtn}
                    </button>
                  </div>
                </div>
                <BeforeAfterInline t={t} kind="logo" />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-3 content-start">
              {items.map((item) => (
                <QueueCard
                  key={item.id}
                  t={t}
                  item={item}
                  onProcess={onProcessOne}
                  onTryGemini={onTryGemini}
                  onEdit={onEdit}
                  onRename={onRename}
                  onDownload={onDownloadOne}
                  onRemove={onRemove}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
