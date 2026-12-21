import React, { useState, useEffect, useCallback } from 'react';
import JSZip from 'jszip';
import Header from './components/Header';
import LogoTab from './components/LogoTab';
import PortraitTab from './components/PortraitTab';
import EditorModal from './components/EditorModal';
import SettingsModal from './components/SettingsModal';
import { TRANSLATIONS } from './utils/i18n';
import { processLogoSmart, mlPersonCutout } from './utils/smartLogo';
import { LOGO_PROMPT, PORTRAIT_PRESETS, LOCAL_PORTRAIT_MODES } from './utils/prompts';
import {
  getStoredApiKey,
  getStorageMode,
  saveApiSettings,
  clearStoredApiKey,
  getStoredModel,
  fileToB64,
  fileToDataURL,
  callGeminiImage,
  GEMINI_MODELS,
} from './utils/geminiApi';
import {
  processLogoLocalFile,
  ensureTransparentCanvas,
  autoTrimDataURL,
  fitSquareDataURL,
  loadImage,
  standardizePortrait,
  createDemoFile,
} from './utils/imageProcessing';

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('cutout_theme') || 'dark');
  const [lang, setLang] = useState(() => localStorage.getItem('cutout_lang') || 'uk');
  const [activeTab, setActiveTabState] = useState(() =>
    window.location.pathname.startsWith('/portraits') ? 'portrait' : 'logo'
  );
  // Вкладки живут на разных адресах (/ и /portraits), переключение без перезагрузки: очереди сохраняются
  const setActiveTab = useCallback((tab) => {
    setActiveTabState(tab);
    const path = tab === 'portrait' ? '/portraits' : '/';
    if (window.location.pathname !== path) window.history.pushState({}, '', path);
  }, []);
  useEffect(() => {
    const onPop = () =>
      setActiveTabState(window.location.pathname.startsWith('/portraits') ? 'portrait' : 'logo');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const [model, setModel] = useState(() => getStoredModel());
  const [storageMode, setStorageMode] = useState(() => getStorageMode());
  const [apiKey, setApiKey] = useState(() => getStoredApiKey());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dragging, setDragging] = useState(false);

  // Logo state & Smart Background Engine parameters
  const [logoItems, setLogoItems] = useState([]);
  const [bgMode, setBgMode] = useState('auto'); // 'auto' | 'custom'
  const [customBgHex, setCustomBgHex] = useState('#ffffff');
  const [bgTolerance, setBgTolerance] = useState(38);
  const [edgeGradation, setEdgeGradation] = useState(55);
  const [cleanLetterHoles, setCleanLetterHoles] = useState(true);
  const [useGeminiLogo, setUseGeminiLogo] = useState(false);
  const [logoPrompt, setLogoPrompt] = useState(LOGO_PROMPT);
  const [localEngine, setLocalEngineState] = useState(
    () => localStorage.getItem('cutout_local_engine') || 'auto'
  ); // 'auto' | 'classic' | 'ai'
  const setLocalEngine = (v) => {
    setLocalEngineState(v);
    localStorage.setItem('cutout_local_engine', v);
  };

  // Portrait state
  const [portraitItems, setPortraitItems] = useState([]);
  const [portraitMode, setPortraitMode] = useState('local_bg_bust');
  const [portraitPrompt, setPortraitPrompt] = useState(PORTRAIT_PRESETS.sport_general.prompt);
  const [autoRemoveBg, setAutoRemoveBg] = useState(true);
  const [autoBustCrop, setAutoBustCrop] = useState(true);
  const [localBgTol, setLocalBgTol] = useState(38);

  const [editorTarget, setEditorTarget] = useState(null);
  const [toasts, setToasts] = useState([]);

  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;

  const notify = useCallback((msg, kind = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, msg, kind }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 3400);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('cutout_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.title = `${t.appName} — ${activeTab === 'portrait' ? t.tabPortraits : t.tabLogos}`;
  }, [activeTab, t]);

  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem('cutout_lang', lang);
  }, [lang]);

  const addFilesToQueue = useCallback((type, files) => {
    const valid = files.filter(
      (f) => f.type.startsWith('image/') || f.name.toLowerCase().endsWith('.svg')
    );
    if (!valid.length) return;
    const ids = valid.map(() => `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    const setter = type === 'logo' ? setLogoItems : setPortraitItems;
    setter((prev) => {
      // защита от дублей: одинаковое имя получает суффикс " (2)", " (3)"…
      const stem = (n) => n.replace(/\.[^.]+$/, '');
      const taken = new Set(prev.map((i) => stem(i.name).toLowerCase()));
      const created = valid.map((f, idx) => {
        const ext = f.name.match(/\.[^.]+$/)?.[0] || '';
        const base = stem(f.name);
        let candidate = base;
        let n = 2;
        while (taken.has(candidate.toLowerCase())) candidate = `${base} (${n++})`;
        taken.add(candidate.toLowerCase());
        return {
          id: ids[idx],
          name: `${candidate}${ext}`,
          file: f,
          status: 'pending',
          result: null,
          errorMsg: null,
        };
      });
      return [...prev, ...created];
    });
  }, []);

  // Файлы можно бросить в любое место окна
  useEffect(() => {
    let depth = 0;
    let internal = false; // перетаскивание изображения из самой страницы (например, готового портрета): оверлей не нужен
    const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    const dragStart = () => {
      internal = true;
    };
    const dragEnd = () => {
      internal = false;
      depth = 0;
      setDragging(false);
    };
    const enter = (e) => {
      if (internal || !hasFiles(e) || editorTarget) return;
      depth++;
      setDragging(true);
    };
    const over = (e) => {
      if (!internal && hasFiles(e)) e.preventDefault();
    };
    const leave = (e) => {
      if (internal || !hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const drop = (e) => {
      if (internal || !hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      if (editorTarget || settingsOpen) return;
      addFilesToQueue(activeTab, [...e.dataTransfer.files]);
    };
    window.addEventListener('dragstart', dragStart);
    window.addEventListener('dragend', dragEnd);
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragstart', dragStart);
      window.removeEventListener('dragend', dragEnd);
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [activeTab, editorTarget, settingsOpen, addFilesToQueue]);

  useEffect(() => {
    const onPaste = (e) => {
      if (editorTarget || settingsOpen) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const imgs = [...(e.clipboardData?.items || [])].filter((i) => i.type.startsWith('image/'));
      if (!imgs.length) return;
      const files = imgs.map((it, idx) => {
        const blob = it.getAsFile();
        const ext = it.type.split('/')[1] || 'png';
        return new File([blob], `paste_${Date.now()}_${idx}.${ext}`, { type: it.type });
      });
      addFilesToQueue(activeTab, files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [activeTab, editorTarget, settingsOpen, addFilesToQueue]);

  // Process single logo with specified action ('bg_trim' | 'trim_only' | 'bg_only')
  const processLogoOne = async (id, action = 'bg_trim', { forceGemini = false, engine: engineOverride = null } = {}) => {
    const gem = forceGemini || useGeminiLogo;
    const item = logoItems.find((i) => i.id === id);
    if (!item || item.status === 'processing') return;

    if (gem && action !== 'trim_only' && !apiKey) {
      setSettingsOpen(true);
      notify(t.keyMissing, 'err');
      return;
    }

    setLogoItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, status: 'processing', errorMsg: null } : i))
    );

    try {
      const targetHex = bgMode === 'custom' ? customBgHex : null;
      let resDataUrl;

      let usedAi = false;
      let usedEngine = gem && action !== 'trim_only' ? 'gemini' : null;
      if (gem && action !== 'trim_only') {
        const b64 = await fileToB64(item.file);
        const rawB64 = await callGeminiImage({
          apiKey,
          b64,
          mimeType: item.file.type,
          prompt: logoPrompt.trim() || LOGO_PROMPT,
          model,
        });
        const img = await loadImage(`data:image/png;base64,${rawB64}`);
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        ensureTransparentCanvas(c, {
          tolerance: bgTolerance,
          edgeGradation,
          cleanLetterHoles,
          targetHex,
        });
        const cutUrl = c.toDataURL('image/png');
        resDataUrl =
          action === 'bg_only' ? cutUrl : await fitSquareDataURL(await autoTrimDataURL(cutUrl, 'transparent', true));
      } else {
        let lastPct = -1;
        resDataUrl = await processLogoSmart(item.file, {
          action,
          engine: engineOverride || localEngine,
          tolerance: bgTolerance,
          edgeGradation,
          cleanLetterHoles,
          targetHex,
          onInfo: ({ engine: used, reason }) => {
            usedEngine = used;
            if (used === 'ai') usedAi = true;
            if (used === 'ai') notify(reason === 'classic_failed' ? t.engineFallbackAi : t.engineUsedAi);
          },
          onProgress: (pct) => {
            if (pct !== lastPct && pct % 20 === 0) {
              lastPct = pct;
              notify(`${t.modelLoading} ${pct}%`);
            }
          },
        });
      }

      setLogoItems((prev) =>
        prev.map((i) =>
          i.id === id ? { ...i, status: 'done', result: resDataUrl, hintGemini: usedAi, usedEngine } : i
        )
      );
    } catch (err) {
      setLogoItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, status: 'error', errorMsg: err.message } : i))
      );
      notify(err.message, 'err');
    }
  };

  // Повторить через Gemini (кнопка-подсказка на карточке, когда локальный ИИ мог потерять мелкий текст)
  const retryWithGemini = (id) => {
    if (!apiKey) {
      setSettingsOpen(true);
      notify(t.keyMissing, 'err');
      return;
    }
    setUseGeminiLogo(true);
    processLogoOne(id, 'bg_trim', { forceGemini: true });
  };

  // Batch runner: processes pending items, or re-applies to all items when tweaking gradation
  const runLogoBatch = async (action = 'bg_trim') => {
    const pending = logoItems.filter((i) => i.status === 'pending');
    const targets = pending.length > 0 ? pending : logoItems;
    for (const item of targets) {
      await processLogoOne(item.id, action);
    }
  };

  const processPortraitOne = async (id) => {
    const item = portraitItems.find((i) => i.id === id);
    if (!item || item.status === 'processing') return;

    const localCfg = LOCAL_PORTRAIT_MODES[portraitMode];
    const aiCfg = PORTRAIT_PRESETS[portraitMode];

    if (!localCfg && !apiKey) {
      setSettingsOpen(true);
      notify(t.keyMissing, 'err');
      return;
    }

    setPortraitItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, status: 'processing', errorMsg: null } : i))
    );

    try {
      let outUrl;
      if (localCfg) {
        let srcUrl = await fileToDataURL(item.file);
        let removeBg = localCfg.removeBg;
        let isCutout = false;
        if (removeBg) {
          // нейросеть вырезает человека, классический метод остаётся запасным вариантом
          try {
            srcUrl = await mlPersonCutout(item.file);
            removeBg = false;
            isCutout = true;
          } catch (e) {
            console.warn('[portrait] нейросеть недоступна, используем классику', e);
          }
        }
        let detectUrl = null;
        if (!localCfg.removeBg && localCfg.autoBustCrop) {
          // «Тільки кадр»: пиксели не трогаем, но голову и плечи ищем по маске нейросети
          try {
            detectUrl = await mlPersonCutout(item.file);
          } catch (e) {
            console.warn('[portrait] маска для кадрирования недоступна', e);
          }
        }
        outUrl = await standardizePortrait(srcUrl, {
          removeBg,
          autoBustCrop: localCfg.autoBustCrop,
          bgTolerance: localBgTol,
          edgeGradation,
          detectUrl,
          isCutout,
        });
      } else {
        const b64 = await fileToB64(item.file);
        const rawB64 = await callGeminiImage({
          apiKey,
          b64,
          mimeType: item.file.type,
          prompt: portraitPrompt,
          model,
        });
        outUrl = await standardizePortrait(`data:image/png;base64,${rawB64}`, {
          removeBg: autoRemoveBg,
          autoBustCrop: aiCfg?.keepOriginalFraming ? false : autoBustCrop,
          bgTolerance: 38,
        });
      }

      setPortraitItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, status: 'done', result: outUrl } : i))
      );
    } catch (err) {
      setPortraitItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, status: 'error', errorMsg: err.message } : i))
      );
      notify(err.message, 'err');
    }
  };

  const processPortraitAll = async () => {
    const pending = portraitItems.filter((i) => i.status === 'pending');
    const targets = pending.length > 0 ? pending : portraitItems;
    for (const item of targets) {
      await processPortraitOne(item.id);
    }
  };

  const downloadItem = (item) => {
    if (!item?.result) return;
    const base = item.name.replace(/\.[^.]+$/, '').trim() || 'cutout';
    const a = document.createElement('a');
    a.href = item.result;
    a.download = `${base}.png`;
    a.click();
  };

  const downloadZip = async (type) => {
    const list = (type === 'logo' ? logoItems : portraitItems).filter(
      (i) => i.status === 'done' && i.result
    );
    if (!list.length) return;
    const zip = new JSZip();
    const folder = zip.folder(`${type}s_cutout`);
    const used = new Map();

    list.forEach((it) => {
      const b64 = it.result.split(',')[1];
      const base = it.name.replace(/\.[^.]+$/, '').trim() || 'image';
      const cnt = used.get(base) || 0;
      used.set(base, cnt + 1);
      folder.file(cnt === 0 ? `${base}.png` : `${base}_${cnt + 1}.png`, b64, { base64: true });
    });

    const blob = await zip.generateAsync({ type: 'blob' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${type}s_cutout.zip`;
    a.click();
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col bg-bg text-txt font-sans">
      <Header
        t={t}
        lang={lang}
        setLang={setLang}
        theme={theme}
        toggleTheme={() => setTheme((th) => (th === 'dark' ? 'light' : 'dark'))}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        logoCount={logoItems.length}
        portraitCount={portraitItems.length}
        currentModel={model}
        hasKey={Boolean(apiKey)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="flex-1 min-h-0 p-4 lg:px-6 lg:py-4 max-w-[1680px] w-full mx-auto flex flex-col lg:overflow-hidden">
        {activeTab === 'logo' ? (
          <LogoTab
            t={t}
            items={logoItems}
            bgMode={bgMode}
            setBgMode={setBgMode}
            customBgHex={customBgHex}
            setCustomBgHex={setCustomBgHex}
            bgTolerance={bgTolerance}
            setBgTolerance={setBgTolerance}
            edgeGradation={edgeGradation}
            setEdgeGradation={setEdgeGradation}
            cleanLetterHoles={cleanLetterHoles}
            setCleanLetterHoles={setCleanLetterHoles}
            useGeminiLogo={useGeminiLogo}
            setUseGeminiLogo={setUseGeminiLogo}
            geminiModelName={GEMINI_MODELS.find((m) => m.id === model)?.name || model}
            logoPrompt={logoPrompt}
            setLogoPrompt={setLogoPrompt}
            onResetLogoPrompt={() => setLogoPrompt(LOGO_PROMPT)}
            onTryGemini={retryWithGemini}
            localEngine={localEngine}
            setLocalEngine={setLocalEngine}
            onAddFiles={(files) => addFilesToQueue('logo', files)}
            onRunLogoBatch={runLogoBatch}
            onProcessOne={(id) => {
              // В режиме «Авто» повторный запуск пробует другой движок: простой фон <-> складний
              const it = logoItems.find((i) => i.id === id);
              let alt = null;
              if (it?.status === 'done' && localEngine === 'auto' && !useGeminiLogo) {
                if (it.usedEngine === 'classic') alt = 'ai';
                else if (it.usedEngine === 'ai') alt = 'classic';
              }
              if (alt) notify(alt === 'ai' ? t.retryAltAi : t.retryAltClassic);
              processLogoOne(id, 'bg_trim', { engine: alt });
            }}
            onEdit={(item) => setEditorTarget({ type: 'logo', item })}
            onRename={(id, name) =>
              setLogoItems((p) => p.map((i) => (i.id === id ? { ...i, name } : i)))
            }
            onDownloadOne={downloadItem}
            onDownloadAll={() => downloadZip('logo')}
            onRemove={(id) => setLogoItems((p) => p.filter((i) => i.id !== id))}
            onClearAll={() => setLogoItems([])}
            onLoadDemo={async () => {
              const f = await createDemoFile('logo');
              addFilesToQueue('logo', [f]);
            }}
          />
        ) : (
          <PortraitTab
            t={t}
            lang={lang}
            items={portraitItems}
            portraitMode={portraitMode}
            onPortraitModeChange={(m) => {
              setPortraitMode(m);
              if (PORTRAIT_PRESETS[m]) setPortraitPrompt(PORTRAIT_PRESETS[m].prompt);
            }}
            prompt={portraitPrompt}
            setPrompt={setPortraitPrompt}
            onResetPrompt={() => {
              if (PORTRAIT_PRESETS[portraitMode]) {
                setPortraitPrompt(PORTRAIT_PRESETS[portraitMode].prompt);
              }
            }}
            autoRemoveBg={autoRemoveBg}
            setAutoRemoveBg={setAutoRemoveBg}
            autoBustCrop={autoBustCrop}
            setAutoBustCrop={setAutoBustCrop}
            geminiModelName={GEMINI_MODELS.find((m) => m.id === model)?.name || model}
            onAddFiles={(files) => addFilesToQueue('portrait', files)}
            onProcessOne={processPortraitOne}
            onProcessAll={processPortraitAll}
            onEdit={(item) => setEditorTarget({ type: 'portrait', item })}
            onRename={(id, name) =>
              setPortraitItems((p) => p.map((i) => (i.id === id ? { ...i, name } : i)))
            }
            onDownloadOne={downloadItem}
            onDownloadAll={() => downloadZip('portrait')}
            onRemove={(id) => setPortraitItems((p) => p.filter((i) => i.id !== id))}
            onClearAll={() => setPortraitItems([])}
            onLoadDemo={async () => {
              const f = await createDemoFile('portrait');
              addFilesToQueue('portrait', [f]);
            }}
          />
        )}
      </main>

      {editorTarget && (
        <EditorModal
          t={t}
          item={editorTarget.item}
          type={editorTarget.type}
          onClose={() => setEditorTarget(null)}
          onSave={(newUrl, newName) => {
            const setter = editorTarget.type === 'logo' ? setLogoItems : setPortraitItems;
            setter((p) =>
              p.map((i) =>
                i.id === editorTarget.item.id
                  ? { ...i, result: newUrl, name: newName, status: 'done' }
                  : i
              )
            );
            setEditorTarget(null);
          }}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          t={t}
          lang={lang}
          currentModel={model}
          currentKey={apiKey}
          currentStorageMode={storageMode}
          onClose={() => setSettingsOpen(false)}
          onClearKey={() => {
            clearStoredApiKey();
            setApiKey('');
          }}
          onSave={({ model: nextModel, apiKey: nextKey, storageMode: nextMode }) => {
            setModel(nextModel);
            setApiKey(nextKey);
            setStorageMode(nextMode);
            saveApiSettings({ model: nextModel, apiKey: nextKey, storageMode: nextMode });
            setSettingsOpen(false);
          }}
        />
      )}

      {dragging && (
        <div className="fixed inset-0 z-[200] bg-black/60 flex items-center justify-center pointer-events-none">
          <div className="px-10 py-8 rounded-card border-2 border-dashed border-accent bg-surface/90 text-center">
            <div className="text-[18px] font-semibold text-txt-strong">{t.dropAnywhere}</div>
            <div className="text-[12px] text-txt-dim mt-1">{t.dropAnywhereSub}</div>
          </div>
        </div>
      )}

      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`px-3.5 py-2.5 rounded-control bg-surface border text-[12px] shadow-lg max-w-xs ${
              toast.kind === 'err'
                ? 'border-accent text-accent-txt'
                : 'border-border-hi text-txt-strong'
            }`}
          >
            {toast.msg}
          </div>
        ))}
      </div>
    </div>
  );
}
