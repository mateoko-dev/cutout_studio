import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { UploadCard, QueuePanel } from './workspace';
import { Segmented, Switch, Accordion } from './ui';
import { PORTRAIT_PRESETS, LOCAL_PORTRAIT_MODES } from '../utils/prompts';

// Вкладка портретов построена по тому же шаблону, что и логотипы:
// слева загрузка + главная кнопка + карточка настроек, справа очередь.
export default function PortraitTab({
  t,
  lang,
  items,
  portraitMode,
  onPortraitModeChange,
  prompt,
  setPrompt,
  onResetPrompt,
  autoRemoveBg,
  setAutoRemoveBg,
  autoBustCrop,
  setAutoBustCrop,
  geminiModelName,
  onAddFiles,
  onProcessOne,
  onProcessAll,
  onEdit,
  onRename,
  onDownloadOne,
  onDownloadAll,
  onRemove,
  onClearAll,
  onLoadDemo,
}) {
  const [promptOpen, setPromptOpen] = useState(false);
  const [lastAiPreset, setLastAiPreset] = useState('sport_general');

  const isLocal = Boolean(LOCAL_PORTRAIT_MODES[portraitMode]);
  const activeAiPreset = PORTRAIT_PRESETS[portraitMode];
  const hasItems = items.length > 0;
  const isBusy = items.some((i) => i.status === 'processing');
  const byGroup = (grp) => Object.entries(PORTRAIT_PRESETS).filter(([, cfg]) => cfg.group === grp);

  const setEngine = (id) => {
    if (id === 'local') {
      if (!isLocal) {
        setLastAiPreset(portraitMode);
        onPortraitModeChange('local_bg_bust');
      }
    } else if (isLocal) {
      onPortraitModeChange(lastAiPreset);
    }
  };

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[364px_1fr] gap-4 lg:h-full">
      {/* LEFT COLUMN */}
      <div className="flex flex-col gap-3 lg:h-full min-h-0 lg:overflow-y-auto no-scrollbar">
        <UploadCard
          t={t}
          onAddFiles={onAddFiles}
          primaryLabel={t.processPortraitsBtn}
          onPrimary={onProcessAll}
          primaryDisabled={!hasItems || isBusy}
        />

        <div className="bg-surface border border-border rounded-card p-3.5 flex flex-col gap-3">
          <div className="space-y-2">
            <div className="text-[12px] font-semibold text-txt-strong">{t.portraitEngineTitle}</div>
            <Segmented
              value={isLocal ? 'local' : 'ai'}
              onChange={setEngine}
              options={[
                { id: 'local', label: t.portraitLocal },
                { id: 'ai', label: t.portraitAi },
              ]}
            />
          </div>

          {isLocal ? (
            <div className="space-y-2">
              <Segmented
                value={portraitMode}
                onChange={onPortraitModeChange}
                options={[
                  { id: 'local_bg_bust', label: t.localModeBust },
                  { id: 'local_bg_only', label: t.localModeBgOnly },
                  { id: 'local_crop_only', label: t.localModeCrop },
                ]}
              />
              <p key={portraitMode} className="fade-up text-[11px] text-txt-faint leading-snug min-h-[30px]">
                {portraitMode === 'local_bg_bust'
                  ? t.localHintBust
                  : portraitMode === 'local_bg_only'
                  ? t.localHintBgOnly
                  : t.localHintCrop}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-[11px] text-txt-faint leading-snug">
                {t.portraitAiHint.replace('{model}', geminiModelName || 'Gemini')}
              </p>
              <div>
                <label className="block text-[12px] font-medium text-txt-dim mb-1.5">{t.presetLabel}</label>
                <select
                  value={portraitMode}
                  onChange={(e) => onPortraitModeChange(e.target.value)}
                  className="w-full h-10 px-3 bg-surface-2 border border-border-hi rounded-control text-[12px] font-medium text-txt-strong focus:outline-none focus:border-accent cursor-pointer"
                >
                  {[
                    [t.groupSports, 'sports'],
                    [t.groupClarity, 'clarity'],
                    [t.groupStudio, 'studio'],
                  ].map(([label, grp]) => (
                    <optgroup key={grp} label={label}>
                      {byGroup(grp).map(([k, cfg]) => (
                        <option key={k} value={k}>
                          {cfg.label[lang] || cfg.label.en}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <Switch checked={autoRemoveBg} onChange={setAutoRemoveBg} label={t.autoRemoveBgLabel} />
              {!activeAiPreset?.keepOriginalFraming && (
                <Switch checked={autoBustCrop} onChange={setAutoBustCrop} label={t.autoBustCropLabel} />
              )}

              <Accordion
                title={t.promptTitle}
                summary={geminiModelName}
                open={promptOpen}
                onToggle={() => setPromptOpen((v) => !v)}
              >
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={6}
                  spellCheck={false}
                  className="w-full max-h-[220px] p-2.5 bg-surface-2 border border-border-hi rounded-control text-[11.5px] leading-relaxed text-txt-strong focus:outline-none focus:border-accent resize-y"
                />
                <button
                  type="button"
                  onClick={onResetPrompt}
                  className="text-[11px] text-txt-dim hover:text-accent-txt flex items-center gap-1 transition-ui"
                >
                  <RotateCcw size={11} />
                  <span>{t.resetPromptBtn}</span>
                </button>
              </Accordion>
            </div>
          )}
        </div>
      </div>

      {/* RIGHT COLUMN: QUEUE */}
      <QueuePanel
        t={t}
        items={items}
        demoLabel={t.tryDemoPortraitBtn}
        kind="portrait"
        onLoadDemo={onLoadDemo}
        onDownloadAll={onDownloadAll}
        onClearAll={onClearAll}
        cardProps={{ onProcess: onProcessOne, onEdit, onRename, onDownload: onDownloadOne, onRemove }}
      />
    </div>
  );
}
