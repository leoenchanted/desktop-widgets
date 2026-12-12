import React, { lazy, Suspense, useEffect, useEffectEvent, useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { flushSync } from 'react-dom';
import { FaExclamationTriangle, FaRedo } from 'react-icons/fa';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import LockScreen from './components/LockScreen';
import DesktopDock from './components/DesktopDock';
import DesktopHome from './components/DesktopHome';
import Launchpad from './components/Launchpad';
import DesktopGuide from './components/DesktopGuide';
import DesktopDialog from './components/ui/DesktopDialog';
import SortableBoard from './components/SortableBoard';
import WidgetPicker from './components/WidgetPicker';
import Header from './components/Header';
import Layout from './components/Layout';
import CommandPalette from './components/CommandPalette';
import ExportImportPanel from './components/ExportImportPanel';
import BackupReminder from './components/BackupReminder';
import ChangelogPanel from './components/ChangelogPanel';
import WallpaperPanel from './components/WallpaperPanel';
import DomainMigrationWarning from './components/DomainMigrationWarning';
import { useSettingsStore } from './store/useSettingsStore';
import { useMarkdownStore } from './store/useMarkdownStore';
import { useCommandPalette } from './hooks/useCommandPalette';
import { useWindowControlsOverlay } from './hooks/useWindowControlsOverlay';
import { useAutoBackup } from './hooks/useAutoBackup';
import { useDesktopTheme } from './hooks/useDesktopTheme';
import { useCardSheen } from './hooks/useCardSheen';
import WorkArea from './components/workarea/WorkArea';
import WorkspaceFxLayer from './components/workarea/WorkspaceFxLayer';
import IconButton from './components/ui/IconButton';
import { WIDGET_REGISTRY, normalizeWidgetLayout } from './config/widgetRegistry';
import { getRecord, putRecord } from './data/localDb';
import { migrateLegacyBackendIfNeeded } from './data/migrations';
import { readInvite } from './canvas/invite';

const CanvasWorkspace = lazy(() => import('./components/CanvasWorkspace'));

const DEFAULT_LAYOUT = [['1', 'clock'], ['3', 'quote'], ['4', 'calendar'], ['2', 'horoscope'], ['5', 'image']]
  .map(([i, type]) => ({ i, type, w: WIDGET_REGISTRY[type].defaultW, h: WIDGET_REGISTRY[type].defaultH }));

function legacyLayout() {
  try {
    const saved = localStorage.getItem('glass_items');
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

function App() {
  const [items, setItems] = useState(DEFAULT_LAYOUT);
  const [dataReady, setDataReady] = useState(false);
  const [startupError, setStartupError] = useState('');
  const [layoutReady, setLayoutReady] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [showExportImport, setShowExportImport] = useState(false);
  const [showChangelog, setShowChangelog] = useState(false);
  const [showWallpaperPanel, setShowWallpaperPanel] = useState(false);
  const [locked, setLocked] = useState(() => !readInvite());
  const [canvasOpen, setCanvasOpen] = useState(() => Boolean(readInvite()));
  const [canvasRouteKey, setCanvasRouteKey] = useState(0);
  const [showLaunchpad, setShowLaunchpad] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [workView, setWorkView] = useState('all');
  const enterDesktopRef = useRef(null);
  const canvasRef = useRef(null);

  const {
    bg,
    ambience,
    isEditMode,
    initializeSettings,
    workspaceFxEnabled,
    workspaceFxMode,
    activeSection,
    setSection,
  } = useSettingsStore();
  const cmdPalette = useCommandPalette(!locked);
  const { theme, toggleTheme } = useDesktopTheme();
  useCardSheen();
  useWindowControlsOverlay();
  useAutoBackup(dataReady);

  useEffect(() => {
    const openInvite = () => {
      if (!readInvite()) return;
      setLocked(false);
      setCanvasOpen(true);
      setCanvasRouteKey(value => value + 1);
    };
    window.addEventListener('hashchange', openInvite);
    return () => window.removeEventListener('hashchange', openInvite);
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        await migrateLegacyBackendIfNeeded();
        await initializeSettings();
        if (!cancelled) setDataReady(true);
      } catch (error) {
        console.error('Failed to initialize local workspace', error);
        if (!cancelled) {
          setStartupError(error?.message || '本地工作台初始化失败');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initializeSettings]);

  useEffect(() => {
    if (!dataReady) return undefined;
    let cancelled = false;

    (async () => {
      const saved = await getRecord('widgets', 'layout');
      let layout = saved?.value;
      let shouldPersistLayout = false;
      if (!layout) {
        layout = legacyLayout() || DEFAULT_LAYOUT;
        shouldPersistLayout = true;
      }

      const normalizedLayout = normalizeWidgetLayout(layout);
      const factoryIds = ['1', '2', '3', '4', '5'];
      const isOldFactoryLayout = normalizedLayout.length === factoryIds.length && normalizedLayout.every((item, index) => {
        const original = DEFAULT_LAYOUT.find(entry => entry.i === factoryIds[index]);
        return item.i === original.i && item.type === original.type && item.w === original.w && item.h === original.h;
      });
      const nextLayout = isOldFactoryLayout ? DEFAULT_LAYOUT : normalizedLayout;
      if (JSON.stringify(nextLayout) !== JSON.stringify(layout)) {
        shouldPersistLayout = true;
      }

      if (shouldPersistLayout) {
        await putRecord('widgets', {
          key: 'layout',
          value: nextLayout,
          updated_at: new Date().toISOString(),
        });
      }
      if (!cancelled) {
        setItems(nextLayout);
        setLayoutReady(true);
      }
    })().catch((error) => {
      if (!cancelled) setStartupError(error?.message || '组件布局暂时无法读取');
    });

    return () => {
      cancelled = true;
    };
  }, [dataReady]);

  useEffect(() => {
    if (!layoutReady) return;
    putRecord('widgets', {
      key: 'layout',
      value: items,
      updated_at: new Date().toISOString(),
    }).catch((error) => {
      console.error('Failed to persist widget layout', error);
    });
  }, [items, layoutReady]);

  useEffect(() => {
    const handler = (event) => {
      if (locked) return;
      if (event.key === 'Escape') {
        setShowWallpaperPanel(false);
        setShowChangelog(false);
        setShowExportImport(false);
      }
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'e') {
        event.preventDefault();
        setShowExportImport((value) => !value);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [locked]);

  const handleAddWidget = (widgetConfig) => {
    const [newItem] = normalizeWidgetLayout([{
      i: uuidv4(),
      w: widgetConfig.defaultW,
      h: widgetConfig.defaultH,
      type: widgetConfig.id,
    }]);
    setItems((current) => [...current, newItem]);
    setShowPicker(false);
  };

  const closeCanvas = () => {
    if (readInvite()) window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setCanvasOpen(false);
  };

  const selectSection = async (section) => {
    if (section === 'canvas') {
      setCanvasOpen(true);
      return;
    }
    if (canvasOpen && canvasRef.current && !await canvasRef.current.saveBeforeExit()) return;
    closeCanvas();
    setSection(section);
  };

  const openApp = (view) => {
    if (view === 'canvas') {
      setCanvasOpen(true);
      setShowLaunchpad(false);
      return;
    }
    setWorkView(view);
    selectSection('work');
  };
  const lockDesktop = async () => {
    if (canvasOpen && canvasRef.current && !await canvasRef.current.saveBeforeExit()) return;
    cmdPalette.close();
    setShowPicker(false);
    setShowLaunchpad(false);
    setLocked(true);
  };
  const enterDesktop = () => { setLocked(false); };

  const saveOpenDocuments = async () => {
    if (canvasRef.current && !await canvasRef.current.saveBeforeExit()) throw new Error('当前画布保存失败');
    const draft = useMarkdownStore.getState();
    if (draft.dirty && !draft.loading) await draft.saveContent();
  };

  const prepareBackupImport = async () => {
    await saveOpenDocuments();
    if (canvasOpen) flushSync(closeCanvas);
  };

  const navigateByKey = useEffectEvent(event => {
    if (locked || event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return;
    if (cmdPalette.isOpen || showExportImport || showChangelog || showWallpaperPanel || showPicker || showLaunchpad || showGuide) return;
    if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
    const section = { 1: 'widgets', 2: 'work', 3: 'canvas' }[event.key];
    if (section) {
      event.preventDefault();
      void selectSection(section);
    }
  });

  useEffect(() => {
    const onKey = event => navigateByKey(event);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  if (!dataReady || !layoutReady || startupError) {
    return (
      <div className="app-shell flex min-h-screen w-full items-center justify-center px-5 text-white">
        <div className="glass-panel w-full max-w-sm p-5 text-center animate-bubble">
          <div className="panel-kicker">Local Workspace</div>
          {startupError ? (
            <>
              <div className="mt-3 flex items-center justify-center gap-2 text-base font-semibold text-[#ffd0d0]">
                <FaExclamationTriangle size={14} />
                本地数据库暂时打不开
              </div>
              <div className="mt-3 rounded-2xl border border-[#ff8d8d]/18 bg-[#ff8d8d]/10 px-3 py-3 text-xs leading-5 text-white/62">
                {startupError}
              </div>
              <div className="mt-3 text-xs leading-5 text-white/42">
                通常是旧标签页或旧 PWA 窗口还占着数据库。先关闭其他本页面窗口，再刷新当前页面。
              </div>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="glass-control mt-4 inline-flex h-10 items-center justify-center gap-2 px-4 text-sm font-semibold text-white/72 hover:text-white"
              >
                <FaRedo size={12} />
                刷新重试
              </button>
            </>
          ) : (
            <>
              <div className="mt-2 text-base font-semibold text-white/88">正在打开本地工作台</div>
              <div className="mt-2 text-xs leading-5 text-white/42">
                正在准备你的组件、记录和个人设置。
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  const currentSection = canvasOpen ? 'canvas' : activeSection;
  const wallpaperStyle = bg ? { '--desktop-wallpaper': 'url(' + JSON.stringify(bg) + ')' } : undefined;
  const widgetBoard = (
    <SortableBoard
      items={items}
      setItems={setItems}
      onRemoveItem={(id) => setItems((current) => current.filter((item) => item.i !== id))}
      isEditMode={isEditMode}
    />
  );

  return (
    <MotionConfig reducedMotion="user">
    <div className="desktop-shell" data-section={currentSection}>
      <div className="ambient-bg" data-wallpaper={ambience} style={wallpaperStyle} aria-hidden="true" />
      {workspaceFxEnabled && <WorkspaceFxLayer enabled mode={workspaceFxMode} scope="global" />}

      <div inert={locked || undefined} aria-hidden={locked || undefined}>
      <div className="desktop-content" ref={enterDesktopRef} tabIndex={-1}>
        <Header
          activeSection={currentSection}
          onSelect={selectSection}
          onOpenWallpaper={() => setShowWallpaperPanel(true)}
          onLaunchpad={() => setShowLaunchpad(true)}
          onSearch={cmdPalette.open}
          theme={theme}
          onToggleTheme={toggleTheme}
        />

        <Layout activeSection={currentSection} widgetBoard={<DesktopHome count={items.length} onOpenApp={openApp} onAdd={() => setShowPicker(true)} onArrange={() => setItems(current => [...current].sort((a, b) => b.h - a.h || b.w - a.w))}>{widgetBoard}</DesktopHome>} workArea={<WorkArea view={workView} onViewChange={setWorkView} visible={currentSection === 'work'} />} />
      </div>

      {!locked && <BackupReminder hidden={currentSection !== 'widgets'} onOpenBackup={() => setShowExportImport(true)} />}

      {!locked && cmdPalette.isOpen && (
        <CommandPalette
          close={cmdPalette.close}
          onAddWidget={handleAddWidget}
          onOpenBackup={() => setShowExportImport(true)}
          activeSection={currentSection}
          onSelectSection={selectSection}
          onOpenGuide={() => setShowGuide(true)}
          onOpenPicker={() => setShowPicker(true)}
        />
      )}

      {!locked && showExportImport && (
        <ExportImportPanel onClose={() => setShowExportImport(false)} onBeforeExport={saveOpenDocuments} onBeforeImport={prepareBackupImport} />
      )}

      {!locked && showChangelog && (
        <ChangelogPanel onClose={() => setShowChangelog(false)} />
      )}

      {!locked && showWallpaperPanel && (
        <WallpaperPanel onClose={() => setShowWallpaperPanel(false)} />
      )}

      {!locked && showPicker && <DesktopDialog title="组件库" onClose={() => setShowPicker(false)}><WidgetPicker onAdd={config => { handleAddWidget(config); selectSection('widgets'); }} /></DesktopDialog>}
      {!locked && showLaunchpad && <Launchpad onClose={() => setShowLaunchpad(false)} onOpenApp={openApp} onWallpaper={() => setShowWallpaperPanel(true)} onBackup={() => setShowExportImport(true)} onWidgets={() => setShowPicker(true)} onHelp={() => setShowGuide(true)} />}
      {!locked && showGuide && <DesktopGuide onClose={() => setShowGuide(false)} onChangelog={() => setShowChangelog(true)} />}
      <DesktopDock activeSection={currentSection} onSection={selectSection} onSearch={cmdPalette.open} onBackup={() => setShowExportImport(true)} onLock={lockDesktop} />
      </div>
      {!locked && canvasOpen && <Suspense fallback={<div className="canvas-route-loading">正在打开画布…</div>}><CanvasWorkspace ref={canvasRef} key={canvasRouteKey} onBack={closeCanvas} /></Suspense>}
      <AnimatePresence onExitComplete={() => { if (!canvasOpen && document.activeElement === document.body) enterDesktopRef.current?.focus({ preventScroll: true }); }}>{locked && <LockScreen key="lock" onEnter={enterDesktop} />}</AnimatePresence>
      <DomainMigrationWarning />
    </div>
    </MotionConfig>
  );
}

export default App;
