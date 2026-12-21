import React, { useState } from 'react';
import { Crop, Scissors, RotateCcw } from 'lucide-react';
import { UploadCard, QueuePanel } from './workspace';
import { Segmented, Switch, Accordion } from './ui';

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
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);

  const hasItems = items.length > 0;
  const isBusy = items.some((i) => i.status === 'processing');

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[364px_1fr] gap-4 lg:h-full">
      {/* LEFT COLUMN: компактно, без прокрутки */}
      <div className="flex flex-col gap-3 lg:h-full min-h-0 lg:overflow-y-auto no-scrollbar">
        <UploadCard
          t={t}
          accept=".png,.jpg,.jpeg,.webp,.svg"
          onAddFiles={onAddFiles}
          primaryLabel={t.mainLogoActionBtn}
          onPrimary={() => onRunLogoBatch('bg_trim')}
          primaryDisabled={!hasItems || isBusy}
        >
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
        </UploadCard>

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
      <QueuePanel
        t={t}
        items={items}
        demoLabel={t.tryDemoLogoBtn}
        onLoadDemo={onLoadDemo}
        onDownloadAll={onDownloadAll}
        onClearAll={onClearAll}
        cardProps={{ onProcess: onProcessOne, onTryGemini, onEdit, onRename, onDownload: onDownloadOne, onRemove }}
      />
    </div>
  );
}
