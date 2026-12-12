import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { FaDownload, FaTrashAlt, FaUndo } from 'react-icons/fa';
import { FiFileText, FiMoreHorizontal, FiZap } from 'react-icons/fi';
import { useMarkdownStore } from '../../store/useMarkdownStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useDebounce } from '../../hooks/useDebounce';
import MarkdownPreview from './MarkdownPreview';
import { countActivityWords } from '../../api/activityApi';
import TabBar from './TabBar';
import MarkdownSearchPanel from './MarkdownSearchPanel';
import MarkdownEditorSettingsPanel from './MarkdownEditorSettingsPanel';
import GlowingTextarea from './GlowingTextarea';
import GlassPanel from '../ui/GlassPanel';
import IconButton from '../ui/IconButton';
import PanelHeader from '../ui/PanelHeader';
const VditorWrapper = lazy(() => import('./VditorWrapper'));

const MarkdownEditor = ({ todayKey }) => {
  const {
    content,
    loading,
    dirty,
    pages,
    activePageId,
    setContent,
    saveContent,
    fetchDates,
    setCurrentDate,
    currentDate,
    addPage,
    removePage,
    switchPage,
    renamePage,
    openPageAt,
  } = useMarkdownStore();
  const {
    editorGlowCaretEnabled,
    editorCaretGlowIntensity,
    setEditorGlowCaretEnabled,
    setEditorCaretGlowIntensity,
  } = useSettingsStore();
  const debouncedPages = useDebounce(pages, 500);
  const [editorMode, setEditorMode] = useState('plain');
  const [toolsOpen, setToolsOpen] = useState(false);
  const [saveState, setSaveState] = useState('idle');
  const [clearedDraft, setClearedDraft] = useState(null);
  const textareaRef = useRef(null);
  const hasEditedRef = useRef(false);
  const pendingSearchJumpRef = useRef(null);

  useEffect(() => {
    setCurrentDate(todayKey);
  }, [setCurrentDate, todayKey]);

  useEffect(() => {
    hasEditedRef.current = false;
    fetchDates();
  }, [currentDate, fetchDates]);

  useEffect(() => {
    if (!dirty || loading || debouncedPages !== pages) return;

    let cancelled = false;
    saveContent()
      .then(() => {
        if (!cancelled) setSaveState('saved');
      })
      .catch(() => {
        if (!cancelled) setSaveState('error');
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedPages, dirty, loading, pages, saveContent]);

  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        hasEditedRef.current = true;
        setSaveState('saving');
        saveContent()
          .then(() => setSaveState('saved'))
          .catch(() => setSaveState('error'));
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [saveContent]);

  const handleChange = (value) => {
    hasEditedRef.current = true;
    setClearedDraft(null);
    setContent(value);
  };

  const handleTextareaChange = (e) => {
    handleChange(e.target.value);
  };

  const handleExportTxt = async () => {
    if (loading) return;

    setSaveState('saving');
    try {
      if (hasEditedRef.current) await saveContent();
      const blob = new Blob(['\ufeff', content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `desktop-widgets-draft-${currentDate}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      setSaveState('saved');
    } catch (error) {
      console.error('Failed to export markdown draft as txt', error);
      setSaveState('error');
    }
  };

  const persistAfterProgrammaticChange = async () => {
    setSaveState('saving');
    try {
      await saveContent();
      setSaveState('saved');
    } catch (error) {
      console.error('Failed to save markdown draft', error);
      setSaveState('error');
    }
  };

  const handleClear = async () => {
    if (!content || loading) return;
    setClearedDraft({ content, date: currentDate, pageId: activePageId });
    hasEditedRef.current = true;
    setContent('');
    await persistAfterProgrammaticChange();
  };

  const handleUndoClear = async () => {
    if (!clearedDraft || clearedDraft.date !== currentDate || clearedDraft.pageId !== activePageId || loading) return;
    hasEditedRef.current = true;
    setContent(clearedDraft.content);
    setClearedDraft(null);
    await persistAfterProgrammaticChange();
  };

  const handleTextareaKeyDown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = textareaRef.current;
      if (!ta) return;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const nextValue = content.slice(0, start) + '  ' + content.slice(end);
      handleChange(nextValue);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 2;
      });
    }
  };

  const handleBeforeDraftSearch = useCallback(async () => {
    if (loading || !hasEditedRef.current) return;

    setSaveState('saving');
    try {
      await saveContent();
      hasEditedRef.current = false;
      setSaveState('saved');
    } catch (error) {
      console.error('Failed to save markdown before searching', error);
      setSaveState('error');
      throw error;
    }
  }, [loading, saveContent]);

  useEffect(() => {
    if (loading || editorMode !== 'plain') return;
    const jump = pendingSearchJumpRef.current;
    const textarea = textareaRef.current;
    if (!jump || !textarea) return;

    requestAnimationFrame(() => {
      const value = textarea.value || '';
      const start = Math.min(jump.matchIndex, value.length);
      const end = Math.min(start + jump.matchLength, value.length);
      const lineHeight = Number.parseFloat(window.getComputedStyle(textarea).lineHeight) || 28;
      const linesBeforeMatch = value.slice(0, start).split('\n').length - 1;

      textarea.focus();
      textarea.setSelectionRange(start, end);
      textarea.scrollTop = Math.max(0, (linesBeforeMatch * lineHeight) - (textarea.clientHeight / 3));
      pendingSearchJumpRef.current = null;
    });
  }, [activePageId, content, currentDate, editorMode, loading]);

  const handleSearchResultSelect = async (result) => {
    if (loading) return;

    setSaveState('saving');
    try {
      if (hasEditedRef.current) await saveContent();
      pendingSearchJumpRef.current = {
        matchIndex: result.matchIndex,
        matchLength: result.matchLength,
      };
      setEditorMode('plain');
      await openPageAt(result.date, result.pageId);
      hasEditedRef.current = false;
      setClearedDraft(null);
      setSaveState('saved');
    } catch (error) {
      console.error('Failed to open markdown search result', error);
      pendingSearchJumpRef.current = null;
      setSaveState('error');
    }
  };

  const status =
    saveState === 'saving'
      ? '保存中'
      : saveState === 'error'
        ? '保存失败'
        : saveState === 'saved'
          ? '已保存'
          : '已自动保存';

  return (
    <GlassPanel as="article" className="surface-card ws-panel journal-panel" data-slot="write" data-module="MarkdownEditor" padded={false}>
      <PanelHeader workspace title="日记草稿" icon={FiFileText} action={
        <div className="md-toolbar">
          <button className={'icon-btn' + (editorGlowCaretEnabled ? ' is-active' : '')} type="button" aria-label="切换光标微光" title="切换光标微光" aria-pressed={editorGlowCaretEnabled} onClick={() => setEditorGlowCaretEnabled(!editorGlowCaretEnabled)}><FiZap size={13} /></button>
          <div className="md-mode-seg" role="group" aria-label="日记模式">
            <button type="button" className={editorMode === 'plain' ? 'is-on' : undefined} aria-pressed={editorMode === 'plain'} onClick={() => setEditorMode('plain')}>编辑</button>
            <button type="button" className={editorMode === 'preview' ? 'is-on' : undefined} aria-pressed={editorMode === 'preview'} onClick={() => setEditorMode('preview')}>预览</button>
          </div>
          <div className="journal-tools">
            <button className="icon-btn" type="button" title="更多日记工具" aria-label="更多日记工具" aria-expanded={toolsOpen} onClick={() => setToolsOpen(value => !value)}><FiMoreHorizontal size={15} /></button>
            {toolsOpen && <div className="journal-tools-panel">
              <MarkdownSearchPanel disabled={loading} onBeforeSearch={handleBeforeDraftSearch} onSelectResult={handleSearchResultSelect} />
              <MarkdownEditorSettingsPanel disabled={loading} glowCaretEnabled={editorGlowCaretEnabled} glowIntensity={editorCaretGlowIntensity} onGlowCaretEnabledChange={setEditorGlowCaretEnabled} onGlowIntensityChange={setEditorCaretGlowIntensity} />
              <IconButton icon={FaDownload} onClick={handleExportTxt} disabled={loading} title="导出 TXT" />
              <IconButton icon={FaTrashAlt} onClick={handleClear} disabled={loading || !content} title="清空当前日期草稿" />
              <IconButton icon={FaUndo} onClick={handleUndoClear} disabled={loading || !clearedDraft || clearedDraft.date !== currentDate || clearedDraft.pageId !== activePageId} title="撤回清空" />
              <button className="ghost-btn" type="button" onClick={() => { setEditorMode(editorMode === 'markdown' ? 'plain' : 'markdown'); setToolsOpen(false); }}>富文本</button>
            </div>}
          </div>
        </div>
      } />

      {pages.length > 0 && <div className="journal-tabs"><TabBar pages={pages} activePageId={activePageId} onSwitch={switchPage} onAdd={addPage} onRemove={removePage} onRename={renamePage} disabled={loading} /></div>}

      <div className="ws-panel-body journal-body scroll-thin">
        {loading ? <p className="panel-empty">加载中…</p> : editorMode === 'markdown' ? (
          <Suspense fallback={<p className="panel-empty">正在打开富文本编辑器…</p>}><VditorWrapper content={content} onContentChange={handleChange} glowCaretEnabled={editorGlowCaretEnabled} glowIntensity={editorCaretGlowIntensity} className="h-full w-full" /></Suspense>
        ) : editorMode === 'preview' ? (
          <div className="md-preview">{content ? <MarkdownPreview content={content} /> : <p className="panel-empty">写下一段文字后，这里会显示预览。</p>}</div>
        ) : (
          <GlowingTextarea ref={textareaRef} value={content} onChange={handleTextareaChange} onKeyDown={handleTextareaKeyDown}
            glowEnabled={editorGlowCaretEnabled} glowIntensity={editorCaretGlowIntensity}
            placeholder={'# 今天想记录点什么？\n\n支持 Markdown，切换右上角即可实时预览。'}
            className="md-textarea scroll-thin" aria-label="日记草稿内容" spellCheck={false} />
        )}
      </div>
      <div className="md-foot"><span aria-live="polite">{status}</span><span>{countActivityWords(content)} 字</span></div>
    </GlassPanel>
  );
};

export default MarkdownEditor;
