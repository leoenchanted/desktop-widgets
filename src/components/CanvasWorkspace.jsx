import { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { FiAlignCenter, FiAlignLeft, FiAlignRight, FiArrowLeft, FiArrowDownLeft, FiCircle, FiCopy, FiEdit3, FiImage, FiLink2, FiMaximize2, FiMinus, FiMousePointer, FiMove, FiPlus, FiShare2, FiSlash, FiSquare, FiTrash2, FiType, FiRotateCw } from 'react-icons/fi';
import { LuListTodo, LuPanelRight, LuScan, LuStickyNote } from 'react-icons/lu';
import {
  DEFAULT_CANVAS_VIEW as DEFAULT_VIEW, createCanvasBoard, deleteCanvasBoard, loadCanvasWorkspace,
  openCanvasBoard, renameCanvasBoard, saveCanvasBoard,
} from '../api/canvasApi';
import { createCanvasSession } from '../canvas/collaboration';
import { createRelayCanvasSession, hasCanvasRelay } from '../canvas/relayCollaboration';
import { createInvite, inviteUrl, readInvite } from '../canvas/invite';
import {
  CANVAS_COLORS, CANVAS_FONTS, SECTION_MIN_SIZE, STICKY_MIN_SIZE, annotationTone, compareVersion,
  containsCanvasBounds, elementBounds, elementsInSections, fontFamily, isCanvasElement, layoutCanvasText, mergeElements, translated,
} from '../canvas/model';
import { fromTaskEditorText, toTaskEditorText, toggleCanvasTask } from '../canvas/tasks';
import { CanvasTaskEditor, SvgTaskButton } from './CanvasTasks';
import { AnnotationPalette, SectionEditor, SectionFrame, StickyNote } from './CanvasAnnotations';
import CanvasGallery from './CanvasGallery';
import '../styles/canvas.css';

const TOOLS = [
  { id: 'select', label: '选择', Icon: FiMousePointer, key: 'V' },
  { id: 'hand', label: '移动画布', Icon: FiMove, key: 'H' },
  { id: 'pen', label: '画笔', Icon: FiEdit3, key: 'P' },
  { id: 'rect', label: '矩形', Icon: FiSquare, key: 'R' },
  { id: 'ellipse', label: '椭圆', Icon: FiCircle, key: 'O' },
  { id: 'line', label: '直线', Icon: FiSlash, key: 'L' },
  { id: 'arrow', label: '箭头', Icon: FiArrowDownLeft, key: 'A' },
  { id: 'text', label: '文字', Icon: FiType, key: 'X' },
  { id: 'sticky', label: '便签', Icon: LuStickyNote, key: 'S' },
  { id: 'section', label: '分区', Icon: LuScan, key: 'Shift+S' },
];

const PRIMARY_TOOLS = ['select', 'hand', 'pen', 'rect', 'arrow', 'text', 'sticky', 'section'];
const ANNOTATION_TOOL_HINTS = { sticky: '点一下画布，在便签上输入文字', section: '拖出虚线分区，再填写名称和备注' };
const STICKY_SIZE = { w: 184, h: 152 };
const PRIMARY_COLORS = [CANVAS_COLORS[0], '#2563eb', '#15803d', '#d97706', '#e11d48'];
const themedInk = color => !color || color === CANVAS_COLORS[0] ? 'var(--ink-primary)' : color;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const CANVAS_CLIPBOARD_TYPE = 'application/x-desktop-widgets-canvas';
const CANVAS_CLIPBOARD_PREFIX = 'desktop-widgets-canvas:';

function readCanvasClipboard(clipboardData) {
  const custom = clipboardData?.getData(CANVAS_CLIPBOARD_TYPE);
  const plain = clipboardData?.getData('text/plain');
  const serialized = custom || (plain?.startsWith(CANVAS_CLIPBOARD_PREFIX) ? plain.slice(CANVAS_CLIPBOARD_PREFIX.length) : '');
  if (!serialized) return null;
  try {
    const data = JSON.parse(serialized);
    if (data?.app !== 'desktop-widgets' || !Array.isArray(data.elements)) return null;
    const elements = data.elements.filter(element => isCanvasElement(element) && !element.deleted
      && Number.isFinite(element.x) && Number.isFinite(element.y));
    return elements.length ? { elements, serialized } : null;
  } catch { return null; }
}

function rectangleBetween(start, end) {
  return { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: Math.abs(end.x - start.x), h: Math.abs(end.y - start.y) };
}

function overlapsRectangle(element, rectangle, padding) {
  const { x, y, w, h } = elementBounds(element);
  return x - padding <= rectangle.x + rectangle.w && x + w + padding >= rectangle.x
    && y - padding <= rectangle.y + rectangle.h && y + h + padding >= rectangle.y;
}

function boundsForElements(elements) {
  const boxes = elements.map(elementBounds);
  const x = Math.min(...boxes.map(box => box.x));
  const y = Math.min(...boxes.map(box => box.y));
  const right = Math.max(...boxes.map(box => box.x + box.w));
  const bottom = Math.max(...boxes.map(box => box.y + box.h));
  return { x, y, w: right - x, h: bottom - y };
}

function isEditingTarget(target) {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}

function textEditorWidth(text, fontSize, family, zoom, left, fixedWidth) {
  if (fixedWidth) return Math.max(80, fixedWidth * zoom);
  const screenFontSize = fontSize * zoom;
  const context = document.createElement('canvas').getContext('2d');
  context.font = `${screenFontSize}px ${family}`;
  const lines = (text || '').split('\n');
  const longestLine = Math.max(...lines.map(line => context.measureText(line || ' ').width));
  const available = Math.max(120, window.innerWidth - Math.max(0, left) - 24);
  return Math.min(Math.max(150, Math.ceil(longestLine + 16)), available, 800 * zoom);
}

async function canvasImage(file) {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') throw new Error('请选择 PNG、JPG、WebP 等图片');
  if (file.size > MAX_IMAGE_BYTES) throw new Error('图片请小于 12 MB');
  let image;
  let temporaryUrl;
  try {
    if ('createImageBitmap' in window) image = await createImageBitmap(file);
    else {
      temporaryUrl = URL.createObjectURL(file);
      image = new Image();
      image.src = temporaryUrl;
      await image.decode();
    }
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const src = canvas.toDataURL('image/webp', .85);
    return { src, width: canvas.width, height: canvas.height };
  } finally {
    image?.close?.();
    if (temporaryUrl) URL.revokeObjectURL(temporaryUrl);
  }
}

function CanvasText({ element, layout, zoom, tasksEnabled, onToggleTask }) {
  const { x, y, w, fontSize, lineStep, lines } = layout;
  const anchor = element.textAlign === 'center' ? 'middle' : element.textAlign === 'right' ? 'end' : 'start';
  const textX = anchor === 'middle' ? x + w / 2 : anchor === 'end' ? x + w : x;
  const lineLeft = width => x + (anchor === 'middle' ? (w - width) / 2 : anchor === 'end' ? w - width : 0);
  const tickSize = Math.max(13, fontSize * .7);

  return <>
    <text x={textX} y={y + fontSize} fill={themedInk(element.color)} fontSize={fontSize}
      fontFamily={fontFamily(element.font)} fontWeight="400" textAnchor={anchor} dominantBaseline="auto" xmlSpace="preserve">
      {lines.map((line, index) => (
        <tspan key={index} x={line.task ? lineLeft(line.width) : textX}
          textAnchor={line.task ? 'start' : undefined} dy={index ? `${element.lineHeight || 1.4}em` : 0}
          className={line.checked ? 'canvas-task-done' : undefined}>{line.text || ' '}</tspan>
      ))}
    </text>
    {lines.map((line, index) => line.task && (
      <SvgTaskButton key={line.task.index} task={line.task} enabled={tasksEnabled}
        x={lineLeft(line.width) + line.width - line.markerWidth / 2} y={y + lineStep * index + fontSize * .64}
        size={tickSize} hitWidth={Math.max(tickSize, 36 / zoom)} hitHeight={Math.min(lineStep, Math.max(tickSize, 32 / zoom))}
        onToggle={() => onToggleTask(line.task.index)} />
    ))}
  </>;
}

function CanvasElement({ element, selected, showResize, editing, stickyEditor, zoom, tasksEnabled, onToggleTask, onPointerDown, onDoubleClick, onResizePointerDown }) {
  if (element.deleted) return null;
  const layout = element.type === 'text' ? layoutCanvasText(element) : elementBounds(element);
  const { x, y, w, h } = layout;
  const common = { stroke: themedInk(element.color), strokeWidth: element.strokeWidth || 3, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' };
  let art;
  if (element.type === 'sticky') art = <StickyNote element={element} {...stickyEditor} zoom={zoom} tasksEnabled={tasksEnabled} onToggleTask={onToggleTask} />;
  if (element.type === 'rect') art = <rect x={x} y={y} width={Math.max(w, 1)} height={Math.max(h, 1)} rx="5" {...common} />;
  if (element.type === 'ellipse') art = <ellipse cx={x + w / 2} cy={y + h / 2} rx={Math.max(w / 2, 1)} ry={Math.max(h / 2, 1)} {...common} />;
  if (element.type === 'line') {
    const endX = element.x + element.w;
    const endY = element.y + element.h;
    const length = Math.hypot(element.w, element.h) || 1;
    const ux = element.w / length;
    const uy = element.h / length;
    art = <><line x1={element.x} y1={element.y} x2={endX} y2={endY} {...common} />{element.arrow && <path d={`M ${endX - ux * 14 - uy * 7} ${endY - uy * 14 + ux * 7} L ${endX} ${endY} L ${endX - ux * 14 + uy * 7} ${endY - uy * 14 - ux * 7}`} {...common} />}</>;
  }
  if (element.type === 'pen') art = <polyline points={(element.points || []).map(point => point.join(',')).join(' ')} {...common} />;
  if (element.type === 'image' && /^data:image\/(png|jpeg|webp|gif);base64,/i.test(element.src || '')) art = <image href={element.src} x={x} y={y} width={w} height={h} preserveAspectRatio="none" />;
  if (element.type === 'text' && !editing) {
    art = <CanvasText element={element} layout={layout} zoom={zoom} tasksEnabled={tasksEnabled} onToggleTask={onToggleTask} />;
  }
  return <g className="canvas-element" data-element-id={element.id} onPointerDown={onPointerDown} onDoubleClick={onDoubleClick}>
    {element.type !== 'sticky' && <rect x={x - 9} y={y - 9} width={Math.max(w, 8) + 18} height={Math.max(h, 8) + 18} fill="transparent" stroke="none" />}
    {art}
    {selected && !editing && <rect className="canvas-selection" x={x - 8} y={y - 8} width={Math.max(w, 8) + 16} height={Math.max(h, 8) + 16} rx="7" />}
    {selected && showResize && element.type === 'text' && !editing && <rect className="canvas-text-resize-handle" x={x + w + 1} y={y + h / 2 - 7} width="14" height="14" rx="4" onPointerDown={onResizePointerDown} aria-label="调整文字框宽度" />}
    {selected && showResize && !editing && !['pen', 'text'].includes(element.type) && <rect className="canvas-resize-handle" x={x + w + 2} y={y + h + 2} width="12" height="12" rx="3" onPointerDown={onResizePointerDown} />}
  </g>;
}

function clearCanvasInvite() {
  if (readInvite()) window.history.replaceState(null, '', window.location.pathname + window.location.search);
}

export default function CanvasWorkspace({ ref, onBack }) {
  const [workspace, setWorkspace] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryBusy, setGalleryBusy] = useState(false);
  const [galleryError, setGalleryError] = useState('');
  const sceneRef = useRef(null);
  const changingRef = useRef(false);
  const galleryButtonRef = useRef(null);
  const galleryId = useId();

  useEffect(() => {
    let cancelled = false;
    loadCanvasWorkspace(readInvite()).then(workspace => {
      if (!cancelled) setWorkspace(workspace);
    }).catch(error => {
      if (!cancelled) setLoadError(error.message);
    });
    return () => { cancelled = true; };
  }, []);

  useImperativeHandle(ref, () => ({
    saveBeforeExit: () => sceneRef.current?.saveBeforeExit() ?? true,
  }));

  const closeGallery = () => {
    setGalleryOpen(false);
    requestAnimationFrame(() => galleryButtonRef.current?.focus({ preventScroll: true }));
  };

  const activateBoard = (board, boards) => {
    clearCanvasInvite();
    setWorkspace({ board, boards, invite: null, isHost: false });
  };

  const runGalleryAction = async action => {
    if (changingRef.current) return false;
    changingRef.current = true;
    setGalleryBusy(true);
    setGalleryError('');
    try {
      await action();
      return true;
    } catch (error) {
      setGalleryError(error.message || '画布操作失败，请重试');
      return false;
    } finally {
      changingRef.current = false;
      setGalleryBusy(false);
    }
  };

  const leaveCurrentBoard = async () => {
    if (sceneRef.current && !await sceneRef.current.saveBeforeExit()) {
      throw new Error('当前画布保存失败，请重试');
    }
  };

  if (!workspace) return (
    <div className="canvas-route-loading">
      {loadError ? <div className="canvas-load-error"><p>画布读取失败。{loadError}</p><button className="ghost-btn is-outline" onClick={onBack}>返回桌面</button></div> : '正在打开本地画布…'}
    </div>
  );

  const { board, boards, invite, isHost } = workspace;
  const title = boards.find(entry => entry.id === board.id)?.title || '共享画布';

  return <>
    <CanvasScene key={board.id} ref={sceneRef} board={board} title={title} initialInvite={invite} initialIsHost={isHost}
      onBack={onBack} galleryId={galleryId} galleryOpen={galleryOpen} galleryButtonRef={galleryButtonRef}
      onOpenGallery={() => { setGalleryError(''); setGalleryOpen(true); }} />
    <CanvasGallery id={galleryId} open={galleryOpen} busy={galleryBusy} error={galleryError}
      boards={boards} activeId={board.id} onClose={closeGallery}
      onOpenBoard={id => runGalleryAction(async () => {
        await leaveCurrentBoard();
        activateBoard(await openCanvasBoard(id), boards);
        closeGallery();
      })}
      onCreate={() => runGalleryAction(async () => {
        await leaveCurrentBoard();
        const result = await createCanvasBoard();
        activateBoard(result.board, result.boards);
        closeGallery();
      })}
      onRename={(id, title) => runGalleryAction(async () => {
        const renamed = await renameCanvasBoard(id, title);
        setWorkspace(current => ({ ...current, boards: current.boards.map(entry => entry.id === id ? renamed : entry) }));
      })}
      onDelete={id => runGalleryAction(async () => {
        const result = await deleteCanvasBoard(id, board.id);
        if (result.board) activateBoard(result.board, result.boards);
        else setWorkspace(current => ({ ...current, boards: result.boards }));
      })} />
  </>;
}

function CanvasScene({ ref, board, title, initialInvite, initialIsHost, onBack, galleryId, galleryOpen, galleryButtonRef, onOpenGallery }) {
  const boardId = board.id;
  const [elements, setElements] = useState(() => Array.isArray(board.elements) ? board.elements : []);
  const elementsRef = useRef(elements);
  const [view, setView] = useState(() => {
    const saved = board.view;
    return saved && [saved.x, saved.y, saved.zoom].every(Number.isFinite) && saved.zoom >= .15 && saved.zoom <= 4 ? saved : DEFAULT_VIEW;
  });
  const viewRef = useRef(view);
  const [tool, setTool] = useState('select');
  const toolRef = useRef('select');
  const [textColor, setTextColor] = useState(CANVAS_COLORS[0]);
  const [strokeColor, setStrokeColor] = useState(CANVAS_COLORS[0]);
  const [stickyTone, setStickyTone] = useState('honey');
  const [sectionTone, setSectionTone] = useState('sky');
  const [annotationDraft, setAnnotationDraft] = useState(null);
  const annotationDraftRef = useRef(null);
  const [sectionPreview, setSectionPreview] = useState(null);
  const [font, setFont] = useState('system');
  const [fontSize, setFontSize] = useState(30);
  const [lineHeight, setLineHeight] = useState(1.4);
  const [textAlign, setTextAlign] = useState('left');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [selectedIds, setSelectedIds] = useState([]);
  const [marquee, setMarquee] = useState(null);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [invite, setInvite] = useState(initialInvite);
  const [isHost, setIsHost] = useState(initialIsHost);
  const [hasSynced, setHasSynced] = useState(!initialInvite || initialIsHost);
  const [sessionNonce, setSessionNonce] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [status, setStatus] = useState(() => ({ state: initialInvite ? 'connecting' : 'local', peers: 0, message: '' }));
  const [shareBusy, setShareBusy] = useState(false);
  const [moreTools, setMoreTools] = useState(false);
  const [notice, setNotice] = useState('');
  const [saveStatus, setSaveStatus] = useState('已保存在此浏览器');
  const workspaceRef = useRef(null);
  const stageRef = useRef(null);
  const fileRef = useRef(null);
  const editRef = useRef(null);
  const taskControlRef = useRef(null);
  const sessionRef = useRef(null);
  const hostRetryCountRef = useRef(0);
  const gestureRef = useRef(null);
  const annotationClickRef = useRef(null);
  const resizePanFrameRef = useRef(null);
  const lastBlankClickRef = useRef(null);
  const spaceRef = useRef(false);
  const [initialClock] = useState(() => elements.reduce((clock, element) => Math.max(clock, Number(element.version?.[0]) || 0), 0));
  const clockRef = useRef(initialClock);
  const liveRef = useRef(false);
  const [actor] = useState(uuidv4);
  const lastSendRef = useRef(0);
  const textSessionRef = useRef(null);
  const undoRef = useRef([]);
  const redoRef = useRef([]);
  const lastPasteRef = useRef({ serialized: '', count: 0 });

  const setViewState = useCallback(next => {
    viewRef.current = next;
    setView(next);
  }, []);

  const zoomAt = useCallback((factor, clientX, clientY) => {
    const rect = stageRef.current.getBoundingClientRect();
    const current = viewRef.current;
    const zoom = Math.max(.15, Math.min(4, current.zoom * factor));
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    setViewState({ x: x - (x - current.x) * zoom / current.zoom, y: y - (y - current.y) * zoom / current.zoom, zoom });
  }, [setViewState]);

  const applyIncoming = useCallback(incoming => {
    const list = Array.isArray(incoming) ? incoming : [incoming];
    for (const element of list) clockRef.current = Math.max(clockRef.current, Number(element?.version?.[0]) || 0);
    const merged = mergeElements(elementsRef.current, list);
    elementsRef.current = merged;
    setElements(merged);
  }, []);

  const commitElements = useCallback((rawElements, send = true) => {
    const changed = rawElements.map(raw => ({ ...raw, version: [++clockRef.current, actor] }));
    applyIncoming(changed);
    setSaveStatus('正在保存…');
    if (send) {
      lastSendRef.current = performance.now();
      for (const element of changed) {
        sessionRef.current?.send({ type: 'element', element }).catch(error => setNotice(error.message));
      }
    }
    return changed;
  }, [applyIncoming, actor]);

  const commit = useCallback((raw, send = true) => commitElements([raw], send)[0], [commitElements]);

  const remember = useCallback((before, after) => {
    const previous = before ? (Array.isArray(before) ? before : [before]) : [];
    const next = after ? (Array.isArray(after) ? after : [after]) : [];
    if (JSON.stringify(previous) === JSON.stringify(next)) return;
    undoRef.current.push({ before: previous, after: next });
    if (undoRef.current.length > 80) undoRef.current.shift();
    redoRef.current = [];
  }, []);

  useEffect(() => {
    liveRef.current = true;
    return () => { liveRef.current = false; };
  }, []);

  useEffect(() => {
    if (!hasSynced) return undefined;
    const timer = setTimeout(() => {
      saveCanvasBoard(boardId, { elements: elementsRef.current, view: viewRef.current })
        .then(() => { if (liveRef.current) setSaveStatus('已保存在此浏览器'); })
        .catch(error => {
          if (!liveRef.current) return;
          setSaveStatus('保存失败');
          setNotice('保存失败：' + error.message);
        });
    }, 350);
    return () => clearTimeout(timer);
  }, [elements, boardId, hasSynced, view]);

  useEffect(() => {
    if (!invite) return undefined;
    let cancelled = false;
    let registrationTimer;
    (hasCanvasRelay ? createRelayCanvasSession : createCanvasSession)({
      invite,
      host: isHost,
      getSnapshot: () => elementsRef.current,
      onMessage: message => {
        if (cancelled) return;
        applyIncoming(message.type === 'snapshot' ? message.elements : message.element);
        if (message.type === 'snapshot') setHasSynced(true);
      },
      onStatus: (state, peers, error) => {
        if (cancelled) return;
        if (state === 'hosting') hostRetryCountRef.current = 0;
        if (isHost && error?.type === 'unavailable-id' && hostRetryCountRef.current < 4) {
          const attempt = ++hostRetryCountRef.current;
          setStatus({ state: 'reconnecting', peers: 0, message: '正在恢复共享房间…' });
          registrationTimer = setTimeout(() => setSessionNonce(value => value + 1), attempt * 1500);
          return;
        }
        setStatus({ state, peers, message: error?.message || '' });
      },
    }).then(session => {
      if (cancelled) session.close();
      else sessionRef.current = session;
    }).catch(error => { if (!cancelled) setStatus({ state: 'error', peers: 0, message: error.message }); });
    return () => {
      cancelled = true;
      if (registrationTimer) clearTimeout(registrationTimer);
      sessionRef.current?.close();
      sessionRef.current = null;
    };
  }, [invite, isHost, applyIncoming, sessionNonce]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (editingId) editRef.current?.focus();
  }, [editingId]);

  const selectedElements = elements.filter(element => selectedIds.includes(element.id) && !element.deleted);
  const selected = selectedElements.length === 1 ? selectedElements[0] : null;
  const editing = elements.find(element => element.id === editingId && !element.deleted);
  const activeTool = spaceHeld ? 'hand' : tool;
  const elementType = selected?.type || tool;
  const annotationType = elementType === 'sticky' || elementType === 'section';
  const propertyMode = selectedElements.length > 1 ? 'multi' : annotationType ? elementType
    : elementType === 'text' ? 'text' : elementType === 'image' ? 'image' : 'shape';
  const isAnnotation = propertyMode === 'sticky' || propertyMode === 'section';
  const draftElement = annotationDraft && elements.find(element => element.id === annotationDraft.id && !element.deleted);
  const editingLeft = editing ? view.x + editing.x * view.zoom : 0;
  const editingTop = editing ? view.y + editing.y * view.zoom : 0;
  const editingWidth = editing ? textEditorWidth(editText, editing.fontSize || 28, fontFamily(editing.font), view.zoom, editingLeft, editing.fixedWidth ? editing.wrapWidth : null) : 0;

  useLayoutEffect(() => {
    if (!editingId || !editRef.current) return undefined;

    const keepEditorInView = () => {
      const shell = editRef.current?.closest('.canvas-text-editor-shell');
      if (!shell) return;
      const stage = stageRef.current.getBoundingClientRect();
      const editor = shell.getBoundingClientRect();
      const properties = workspaceRef.current.querySelector('.canvas-properties')?.getBoundingClientRect();
      const bottomHud = workspaceRef.current.querySelector('.canvas-hud-bottom-right').getBoundingClientRect();
      const toolbox = workspaceRef.current.querySelector('.canvas-toolbox').getBoundingClientRect();
      const lowerToolbox = matchMedia('(max-width: 820px)').matches ? toolbox.top : stage.bottom;
      const top = Math.max(stage.top + 16, (properties?.bottom || stage.top) + 10);
      const bottom = Math.min(bottomHud.top, lowerToolbox) - 10;
      const available = Math.max(64, bottom - top);
      const height = Math.min(available, shell.firstElementChild.scrollHeight);
      const editorTop = Math.max(top, Math.min(editor.top, bottom - height));
      const editorLeft = Math.max(stage.left + 12, Math.min(editor.left, stage.right - editor.width - 16));
      shell.style.maxHeight = Math.max(64, bottom - editorTop) + 'px';
      const dx = editorLeft - editor.left;
      const dy = editorTop - editor.top;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        setViewState({ ...viewRef.current, x: viewRef.current.x + dx, y: viewRef.current.y + dy });
      }
    };

    keepEditorInView();
    window.addEventListener('resize', keepEditorInView);
    return () => window.removeEventListener('resize', keepEditorInView);
  }, [editText, editingId, editingWidth, setViewState]);

  const screenToWorld = useCallback((clientX, clientY) => {
    const rect = stageRef.current.getBoundingClientRect();
    const current = viewRef.current;
    return { x: (clientX - rect.left - current.x) / current.zoom, y: (clientY - rect.top - current.y) / current.zoom };
  }, []);

  const updateTextResize = useCallback((gesture, clientX) => {
    const width = Math.max(80, Math.round(screenToWorld(clientX, gesture.clientY).x - gesture.bounds.x));
    const current = elementsRef.current.find(element => element.id === gesture.id);
    if (!current || (current.wrapWidth === width && current.fixedWidth)) return;
    commit({ ...gesture.before, wrapWidth: width, fixedWidth: true }, performance.now() - lastSendRef.current > 65);
  }, [commit, screenToWorld]);

  const startTextResizePan = useCallback(() => {
    if (resizePanFrameRef.current !== null) return;
    const tick = () => {
      resizePanFrameRef.current = null;
      const gesture = gestureRef.current;
      if (gesture?.mode !== 'resize-text' || !gesture.moved) return;
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return;
      const edge = 56;
      const distance = rect.right - gesture.clientX;
      if (distance >= edge || gesture.clientX < rect.left) return;
      const strength = Math.min(1, Math.max(0, (edge - distance) / edge));
      setViewState({ ...viewRef.current, x: viewRef.current.x - (2 + strength * 14) });
      updateTextResize(gesture, gesture.clientX);
      resizePanFrameRef.current = requestAnimationFrame(tick);
    };
    resizePanFrameRef.current = requestAnimationFrame(tick);
  }, [setViewState, updateTextResize]);

  useEffect(() => () => {
    if (resizePanFrameRef.current !== null) cancelAnimationFrame(resizePanFrameRef.current);
  }, []);

  const beginText = (element, isNew = false) => {
    textSessionRef.current = { id: element.id, before: isNew ? null : element };
    setEditingId(element.id);
    setEditText(toTaskEditorText(element.text));
    setSelectedIds([element.id]);
  };

  const createEditableText = point => {
    const created = commit({ id: uuidv4(), type: 'text', x: point.x, y: point.y, text: '', font, fontSize, lineHeight, textAlign, color: textColor });
    beginText(created, true);
    setTool('select'); toolRef.current = 'select';
  };

  const finishText = () => {
    const session = textSessionRef.current;
    if (!editing || session?.id !== editing.id) return;
    textSessionRef.current = null;
    const text = fromTaskEditorText(editText);
    const updated = commit(text ? { ...editing, text, wrapWidth: editing.fixedWidth ? editing.wrapWidth : editingWidth / viewRef.current.zoom } : { ...editing, deleted: true });
    if (text || session.before) remember(session.before, updated);
    setEditingId(null);
  };

  const updateAnnotation = (patch) => {
    if (!annotationDraftRef.current) return;
    const draft = { ...annotationDraftRef.current, ...patch };
    annotationDraftRef.current = draft;
    setAnnotationDraft(draft);
  };

  const saveAnnotation = useCallback((draft) => {
    const current = elementsRef.current.find(element => element.id === draft.id);
    if (!current || current.deleted) return null;
    const properties = current.type === 'sticky'
      ? { text: fromTaskEditorText(draft.text), h: draft.h, minH: draft.minH }
      : { title: draft.title.trim(), note: draft.note.trim() };
    const changed = Object.entries(properties).some(([key, value]) => current[key] !== value);
    return changed ? commit({ ...current, ...properties }) : current;
  }, [commit]);

  useEffect(() => {
    if (!annotationDraft) return undefined;
    const timer = setTimeout(() => {
      if (annotationDraftRef.current === annotationDraft) saveAnnotation(annotationDraft);
    }, 260);
    return () => clearTimeout(timer);
  }, [annotationDraft, saveAnnotation]);

  const finishAnnotation = () => {
    const draft = annotationDraftRef.current;
    if (!draft) return;
    annotationDraftRef.current = null;
    setAnnotationDraft(null);
    const updated = saveAnnotation(draft);
    if (!updated) return;
    const keys = updated.type === 'sticky' ? ['text', 'h', 'minH'] : ['title', 'note'];
    if (!draft.before || keys.some(key => draft.before[key] !== updated[key])) remember(draft.before, updated);
  };

  const editAnnotation = (element, created = false) => {
    if (!hasSynced || annotationDraftRef.current?.id === element.id) return;
    finishAnnotation();
    const minH = element.minH ?? element.h;
    const draft = {
      id: element.id, before: created ? null : element,
      title: element.title || '', note: element.note || '', text: toTaskEditorText(element.text), h: element.h, minH,
    };
    annotationDraftRef.current = draft;
    setAnnotationDraft(draft);
    setSelectedIds([element.id]);
    setTool('select');
    toolRef.current = 'select';
  };

  const createSticky = (point) => {
    const stage = stageRef.current;
    const { zoom, x, y } = viewRef.current;
    const width = STICKY_SIZE.w * zoom;
    const height = STICKY_SIZE.h * zoom;
    const placeLeft = Math.max(12, Math.min(point.x * zoom + x - width / 2, stage.clientWidth - width - 12));
    const placeTop = Math.max(66, Math.min(point.y * zoom + y - 28 * zoom, stage.clientHeight - height - 152));
    const element = commit({
      id: uuidv4(), type: 'sticky', tone: stickyTone, text: '',
      x: (placeLeft - x) / zoom, y: (placeTop - y) / zoom, ...STICKY_SIZE, minH: STICKY_SIZE.h,
    });
    editAnnotation(element, true);
  };

  const createSection = (bounds) => {
    const element = commit({
      id: uuidv4(), type: 'section', title: '', note: '', tone: sectionTone,
      x: bounds.x, y: bounds.y, w: Math.max(SECTION_MIN_SIZE.w, bounds.w), h: Math.max(SECTION_MIN_SIZE.h, bounds.h),
    });
    editAnnotation(element, true);
  };

  const sectionFromSelection = () => {
    const selectedObjects = selectedElements.filter(element => element.type !== 'section');
    if (!selectedObjects.length || !hasSynced) return;
    const { x, y, w, h } = boundsForElements(selectedObjects);
    const padding = 22;
    createSection({ x: x - padding, y: y - padding, w: w + padding * 2, h: h + padding * 2 });
  };

  const elementsToMove = (selection) => elementsInSections(elementsRef.current, selection);

  const elementsInMarquee = (rectangle, padding) => elementsRef.current.filter(element => {
    if (element.deleted) return false;
    if (element.type === 'section') return containsCanvasBounds(rectangle, elementBounds(element));
    return overlapsRectangle(element, rectangle, padding);
  });

  const handleStageDown = (event) => {
    if (event.button !== 0 && event.button !== 1) return;
    if (!hasSynced) return;
    const point = screenToWorld(event.clientX, event.clientY);
    const currentTool = toolRef.current;
    annotationClickRef.current = null;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (event.button === 1 || spaceRef.current || currentTool === 'hand') {
      lastBlankClickRef.current = null;
      gestureRef.current = { mode: 'pan', clientX: event.clientX, clientY: event.clientY, view: viewRef.current };
      return;
    }
    if (currentTool === 'select') {
      setSelectedIds([]);
      gestureRef.current = { mode: 'marquee', start: point, clientX: event.clientX, clientY: event.clientY };
      return;
    }
    lastBlankClickRef.current = null;
    if (currentTool === 'text' || currentTool === 'sticky' || currentTool === 'section') {
      gestureRef.current = { mode: currentTool, point };
      return;
    }
    const type = currentTool === 'arrow' ? 'line' : currentTool;
    const raw = { id: uuidv4(), type, x: point.x, y: point.y, w: 0, h: 0, color: strokeColor, strokeWidth, ...(currentTool === 'arrow' ? { arrow: true } : {}), ...(type === 'pen' ? { points: [[point.x, point.y]] } : {}) };
    const created = commit(raw);
    gestureRef.current = { mode: 'draw', id: created.id, start: point, before: null };
    setSelectedIds([created.id]);
  };

  const handleElementDown = (event, element) => {
    if (toolRef.current !== 'select' || spaceRef.current || event.button !== 0 || editingId || !hasSynced) return;
    event.stopPropagation();
    lastBlankClickRef.current = null;
    event.currentTarget.setPointerCapture(event.pointerId);
    const moving = elementsToMove(selectedIds.includes(element.id) ? selectedElements : [element]);
    if (!selectedIds.includes(element.id)) setSelectedIds([element.id]);
    gestureRef.current = { mode: 'move', start: screenToWorld(event.clientX, event.clientY), before: moving };
  };

  const handleResizeDown = (event, element) => {
    if (toolRef.current !== 'select' || spaceRef.current || event.button !== 0 || !hasSynced) return;
    event.stopPropagation();
    stageRef.current.setPointerCapture(event.pointerId);
    gestureRef.current = { mode: element.type === 'text' ? 'resize-text' : 'resize', id: element.id, before: element, bounds: elementBounds(element), clientX: event.clientX, clientY: event.clientY, startClientX: event.clientX, startClientY: event.clientY };
  };

  const handleStageMove = (event) => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    if (gesture.mode === 'pan') {
      setViewState({ ...gesture.view, x: gesture.view.x + event.clientX - gesture.clientX, y: gesture.view.y + event.clientY - gesture.clientY });
      return;
    }
    const point = screenToWorld(event.clientX, event.clientY);
    if (gesture.mode === 'section') {
      setSectionPreview(rectangleBetween(gesture.point, point));
      return;
    }
    if (gesture.mode === 'marquee') {
      if (Math.hypot(event.clientX - gesture.clientX, event.clientY - gesture.clientY) <= 6) return;
      const rectangle = rectangleBetween(gesture.start, point);
      setMarquee(rectangle);
      const padding = 6 / viewRef.current.zoom;
      setSelectedIds(elementsInMarquee(rectangle, padding).map(element => element.id));
      return;
    }
    if (gesture.mode === 'move') {
      const dx = point.x - gesture.start.x;
      const dy = point.y - gesture.start.y;
      if (Math.hypot(dx, dy) * viewRef.current.zoom <= 2) return;
      gesture.moved = true;
      commitElements(gesture.before.map(element => translated(element, dx, dy)), event.timeStamp - lastSendRef.current > 65);
      return;
    }
    const previous = elementsRef.current.find(element => element.id === gesture.id);
    if (!previous) return;
    let next;
    if (gesture.mode === 'resize-text') {
      gesture.clientX = event.clientX;
      gesture.clientY = event.clientY;
      gesture.moved ||= Math.hypot(event.clientX - gesture.startClientX, event.clientY - gesture.startClientY) > 3;
      if (!gesture.moved) return;
      updateTextResize(gesture, event.clientX);
      startTextResizePan();
      return;
    }
    else if (gesture.mode === 'resize') {
      const minimum = previous.type === 'sticky' ? STICKY_MIN_SIZE : previous.type === 'section' ? SECTION_MIN_SIZE : { w: 16, h: 16 };
      const resizedHeight = Math.max(minimum.h, point.y - gesture.bounds.y);
      next = {
        ...gesture.before, x: gesture.bounds.x, y: gesture.bounds.y,
        w: Math.max(minimum.w, point.x - gesture.bounds.x), h: resizedHeight,
        ...(previous.type === 'sticky' ? { minH: resizedHeight } : {}),
      };
    }
    else if (previous.type === 'pen') {
      const last = previous.points.at(-1);
      if (Math.hypot(point.x - last[0], point.y - last[1]) < 2 / viewRef.current.zoom) return;
      next = { ...previous, points: [...previous.points, [point.x, point.y]] };
    } else next = { ...previous, w: point.x - gesture.start.x, h: point.y - gesture.start.y };
    commit(next, event.timeStamp - lastSendRef.current > 65);
  };

  const handleStageUp = (event) => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    if (resizePanFrameRef.current !== null) {
      cancelAnimationFrame(resizePanFrameRef.current);
      resizePanFrameRef.current = null;
    }
    if (gesture.mode === 'sticky' || gesture.mode === 'section') {
      gestureRef.current = null;
      setSectionPreview(null);
      if (stageRef.current?.hasPointerCapture(event.pointerId)) stageRef.current.releasePointerCapture(event.pointerId);
      if (event.type === 'pointercancel') return;
      if (gesture.mode === 'sticky') {
        annotationClickRef.current = { tool: 'sticky', point: gesture.point };
      } else {
        const end = screenToWorld(event.clientX, event.clientY);
        const bounds = rectangleBetween(gesture.point, end);
        if ((bounds.w + bounds.h) * viewRef.current.zoom < 8) {
          annotationClickRef.current = { tool: 'section', point: gesture.point };
        } else createSection(bounds);
      }
      return;
    }
    if (gesture.mode === 'marquee') {
      const distance = Math.hypot(event.clientX - gesture.clientX, event.clientY - gesture.clientY);
      if (distance <= 6) {
        const previous = lastBlankClickRef.current;
        if (previous && event.timeStamp - previous.time <= 400 && Math.hypot(event.clientX - previous.x, event.clientY - previous.y) <= 8) {
          lastBlankClickRef.current = null;
          createEditableText(screenToWorld(event.clientX, event.clientY));
        } else lastBlankClickRef.current = { time: event.timeStamp, x: event.clientX, y: event.clientY };
      } else {
        const rectangle = rectangleBetween(gesture.start, screenToWorld(event.clientX, event.clientY));
        const padding = 6 / viewRef.current.zoom;
        setSelectedIds(elementsInMarquee(rectangle, padding).map(element => element.id));
        lastBlankClickRef.current = null;
      }
      setMarquee(null);
      gestureRef.current = null;
      if (stageRef.current?.hasPointerCapture(event.pointerId)) stageRef.current.releasePointerCapture(event.pointerId);
      return;
    }
    if (gesture.mode === 'text') {
      createEditableText(gesture.point);
      gestureRef.current = null;
      if (stageRef.current?.hasPointerCapture(event.pointerId)) stageRef.current.releasePointerCapture(event.pointerId);
      return;
    }
    if (gesture.mode === 'move') {
      if (gesture.moved) {
        const after = commitElements(gesture.before.map(element => elementsRef.current.find(current => current.id === element.id)).filter(Boolean));
        remember(gesture.before, after);
      }
    } else if (gesture.mode !== 'pan' && !(gesture.mode === 'resize-text' && !gesture.moved)) {
      let after = elementsRef.current.find(element => element.id === gesture.id);
      if (after && gesture.mode === 'draw' && after.type !== 'pen' && Math.abs(after.w) + Math.abs(after.h) < 5) {
        after = commit({ ...after, w: after.type === 'line' ? 150 : 180, h: after.type === 'line' ? 0 : 110 });
      } else if (after) after = commit(after);
      if (after) remember(gesture.before, after);
    }
    lastBlankClickRef.current = null;
    if (gesture.mode === 'draw') {
      setTool('select'); toolRef.current = 'select';
    }
    gestureRef.current = null;
    if (stageRef.current?.hasPointerCapture(event.pointerId)) stageRef.current.releasePointerCapture(event.pointerId);
  };

  const placeAnnotationOnClick = (event) => {
    // Touch taps synthesize a click after pointerup. Opening the editor on that click keeps its focus.
    const pending = annotationClickRef.current;
    if (!pending) return;
    annotationClickRef.current = null;
    event.preventDefault();
    if (pending.tool === 'sticky') createSticky(pending.point);
    else createSection({ ...pending.point, w: 320, h: 216 });
  };

  const changeSelected = (patch) => {
    if (!selected) return;
    const before = elementsRef.current.find(element => element.id === selected.id && !element.deleted);
    if (!before) return;
    const after = commit({ ...before, ...patch });
    remember(before, after);
  };

  const toggleTask = (id, index) => {
    const before = elementsRef.current.find(element => element.id === id && !element.deleted);
    if (!before || !hasSynced || toolRef.current !== 'select' || spaceRef.current) return;
    const text = toggleCanvasTask(before.text, index);
    if (text !== before.text) remember(before, commit({ ...before, text }));
  };

  const deleteSelected = () => {
    if (!selectedElements.length) return;
    const after = selectedElements.map(element => commit({ ...element, deleted: true }));
    remember(selectedElements, after);
    setSelectedIds([]);
  };

  const historyStep = (direction) => {
    const source = direction === 'undo' ? undoRef.current : redoRef.current;
    const destination = direction === 'undo' ? redoRef.current : undoRef.current;
    const entry = source.pop();
    if (!entry) return;
    destination.push(entry);
    const target = direction === 'undo' ? entry.before : entry.after;
    for (const element of entry.after) commit(target.find(item => item.id === element.id) || { ...element, deleted: true });
    for (const element of target) if (!entry.after.some(item => item.id === element.id)) commit(element);
    setSelectedIds(target.filter(element => !element.deleted).map(element => element.id));
  };

  const addImage = async (file, point = null) => {
    if (!hasSynced) { setNotice('正在等待共享画布同步'); return; }
    try {
      const image = await canvasImage(file);
      if (!liveRef.current) return;
      const center = point || screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
      const width = Math.min(500, image.width);
      const height = width * image.height / image.width;
      const after = commit({ id: uuidv4(), type: 'image', x: center.x - width / 2, y: center.y - height / 2, w: width, h: height, src: image.src });
      remember(null, after);
      setSelectedIds([after.id]);
      setTool('select'); toolRef.current = 'select';
    } catch (error) { setNotice(error.message); }
  };

  useEffect(() => {
    const onKeyDown = event => {
      if (galleryOpen || isEditingTarget(event.target) || event.isComposing) return;
      if (event.code === 'Space') {
        if (event.target === galleryButtonRef.current || event.target.closest?.('[role="checkbox"], .canvas-task-format')) return;
        event.preventDefault();
        spaceRef.current = true;
        setSpaceHeld(true);
        return;
      }
      if (event.key === 'Escape') {
        setSelectedIds([]);
        setMarquee(null);
        setSectionPreview(null);
        if (['section', 'sticky'].includes(gestureRef.current?.mode)) gestureRef.current = null;
        setShareOpen(false);
        selectTool('select');
        return;
      }
      if (event.key === 'Enter' && ['text', 'sticky', 'section'].includes(selected?.type) && event.target.tagName !== 'BUTTON') {
        event.preventDefault();
        if (selected.type === 'text') beginText(selected);
        else editAnnotation(selected);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd' && selectedElements.length) {
        event.preventDefault();
        const duplicates = commitElements(elementsToMove(selectedElements).map(element => ({ ...translated(element, 24, 24), id: uuidv4() })));
        remember(null, duplicates);
        setSelectedIds(duplicates.map(element => element.id));
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); historyStep(event.shiftKey ? 'redo' : 'undo'); return; }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') { event.preventDefault(); historyStep('redo'); return; }
      if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); deleteSelected(); return; }
      if (selectedElements.length && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault();
        const distance = event.shiftKey ? 10 : 1;
        const dx = event.key === 'ArrowLeft' ? -distance : event.key === 'ArrowRight' ? distance : 0;
        const dy = event.key === 'ArrowUp' ? -distance : event.key === 'ArrowDown' ? distance : 0;
        const moving = elementsToMove(selectedElements);
        const after = commitElements(moving.map(element => translated(element, dx, dy)));
        remember(moving, after);
        return;
      }
      const key = event.shiftKey && event.key.toLowerCase() === 's' ? 'shift+s' : event.key.toLowerCase();
      const shortcut = TOOLS.find(entry => entry.key.toLowerCase() === key);
      if (shortcut && !event.ctrlKey && !event.metaKey && !event.altKey) selectTool(shortcut.id);
    };
    const onKeyUp = event => { if (event.code === 'Space') { spaceRef.current = false; setSpaceHeld(false); } };
    const onBlur = () => { spaceRef.current = false; setSpaceHeld(false); };
    const onCopy = event => {
      if (galleryOpen || isEditingTarget(event.target) || !selectedElements.length || !event.clipboardData) return;
      const serialized = JSON.stringify({ app: 'desktop-widgets', elements: elementsToMove(selectedElements) });
      event.clipboardData.setData('text/plain', `${CANVAS_CLIPBOARD_PREFIX}${serialized}`);
      event.clipboardData.setData(CANVAS_CLIPBOARD_TYPE, serialized);
      event.preventDefault();
      lastPasteRef.current = { serialized: '', count: 0 };
    };
    const onPaste = event => {
      if (galleryOpen || isEditingTarget(event.target)) return;
      const copied = readCanvasClipboard(event.clipboardData);
      if (copied) {
        event.preventDefault();
        if (!hasSynced) { setNotice('正在等待共享画布同步'); return; }
        const count = lastPasteRef.current.serialized === copied.serialized ? lastPasteRef.current.count + 1 : 1;
        lastPasteRef.current = { serialized: copied.serialized, count };
        const duplicates = commitElements(copied.elements.map(element => ({ ...translated(element, 24 * count, 24 * count), id: uuidv4(), deleted: false })));
        remember(null, duplicates);
        setSelectedIds(duplicates.map(element => element.id));
        setTool('select'); toolRef.current = 'select';
        return;
      }
      const file = Array.from(event.clipboardData?.files || []).find(item => item.type.startsWith('image/'));
      if (file) { event.preventDefault(); addImage(file); }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('copy', onCopy);
    window.addEventListener('paste', onPaste);
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur); window.removeEventListener('copy', onCopy); window.removeEventListener('paste', onPaste); };
  });

  useEffect(() => {
    const workspace = workspaceRef.current;
    const onWheel = event => {
      if (!stageRef.current?.contains(event.target) || isEditingTarget(event.target)) return;
      event.preventDefault();
      const factor = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
      if (event.shiftKey || (!event.deltaY && event.deltaX)) {
        setViewState({ ...viewRef.current, x: viewRef.current.x - (event.deltaX || event.deltaY) * factor });
        return;
      }
      const delta = Math.max(-120, Math.min(120, event.deltaY * factor));
      zoomAt(Math.exp(-delta * 0.0025), event.clientX, event.clientY);
    };
    workspace.addEventListener('wheel', onWheel, { passive: false });
    return () => workspace.removeEventListener('wheel', onWheel);
  }, [setViewState, zoomAt]);

  const fitCanvas = () => {
    const visible = elementsRef.current.filter(element => !element.deleted);
    if (!visible.length) { setViewState(DEFAULT_VIEW); return; }
    const bounds = boundsForElements(visible);
    const rect = stageRef.current.getBoundingClientRect();
    const zoom = Math.max(.15, Math.min(1.5, Math.min((rect.width - 180) / Math.max(100, bounds.w), (rect.height - 180) / Math.max(100, bounds.h))));
    setViewState({ x: rect.width / 2 - (bounds.x + bounds.w / 2) * zoom, y: rect.height / 2 - (bounds.y + bounds.h / 2) * zoom, zoom });
  };

  const startShare = async () => {
    setShareBusy(true);
    const next = createInvite();
    finishText();
    finishAnnotation();
    try {
      hostRetryCountRef.current = 0;
      await saveCanvasBoard(boardId, { elements: elementsRef.current, view: viewRef.current, shareRoom: next });
      if (!liveRef.current) return;
      window.history.replaceState(null, '', inviteUrl(next));
      setIsHost(true);
      setInvite(next);
      setStatus({ state: 'connecting', peers: 0, message: '' });
      setShareOpen(true);
    } catch (error) { setNotice('共享未启动：' + error.message); }
    finally { setShareBusy(false); }
  };

  const stopShare = async () => {
    setShareBusy(true);
    try {
      await saveCanvasBoard(boardId, { shareRoom: null });
      if (!liveRef.current) return;
      clearCanvasInvite();
      setInvite(null);
      setIsHost(false);
      setStatus({ state: 'local', peers: 0, message: '' });
      setShareOpen(false);
    } catch (error) { setNotice('共享未结束：' + error.message); }
    finally { setShareBusy(false); }
  };

  const saveBeforeExit = async () => {
    if (!hasSynced) return true;
    finishText();
    finishAnnotation();
    try {
      await saveCanvasBoard(boardId, { elements: elementsRef.current, view: viewRef.current });
      return true;
    } catch (error) {
      setNotice('保存失败：' + error.message);
      return false;
    }
  };
  useImperativeHandle(ref, () => ({ saveBeforeExit }));

  const leaveCanvas = async () => {
    if (await saveBeforeExit()) onBack();
  };

  const selectTool = (id) => {
    finishAnnotation();
    setTool(id);
    toolRef.current = id;
    if (id !== 'select' && id !== 'hand') setSelectedIds([]);
  };

  const selectAnnotationTone = (tone) => {
    if (propertyMode === 'sticky') setStickyTone(tone);
    else setSectionTone(tone);
    if (selected) changeSelected({ tone });
  };

  const selectColor = (color) => {
    if (propertyMode === 'text') setTextColor(color);
    else setStrokeColor(color);
    if (selected) changeSelected({ color });
  };

  const clearCanvas = () => {
    if (!hasSynced) return;
    const visible = elementsRef.current.filter(element => !element.deleted);
    if (!visible.length || !window.confirm('清空当前画布？可使用撤销恢复。')) return;
    const removed = visible.map(element => commit({ ...element, deleted: true }));
    remember(visible, removed);
    setSelectedIds([]);
  };

  const copyShare = async () => {
    try { await navigator.clipboard.writeText(inviteUrl(invite)); setNotice('邀请链接已复制'); }
    catch { setNotice('请手动复制下面的邀请链接'); }
  };

  const retryShare = () => {
    setStatus({ state: 'connecting', peers: 0, message: '' });
    setSessionNonce(value => value + 1);
  };

  const statusText = status.state === 'hosting' ? `正在共享 · ${status.peers} 人已加入` : status.state === 'connected' ? '实时连接中' : status.state === 'connecting' ? '正在连接…' : status.state === 'reconnecting' ? status.message || '正在重新连接…' : status.state === 'error' ? `连接失败：${status.message || '请稍后重试'}` : status.state === 'decrypt-error' ? '解密失败，请检查邀请链接' : status.state === 'disconnected' ? '连接已断开，画布仍保存在本机' : '仅在此浏览器';

  return <div className="canvas-workspace canvas-shell is-active" ref={workspaceRef} data-module="CanvasWorkspace" aria-label="无限画布">
    <div className="canvas-corner-actions">
      <button className="canvas-back icon-btn" type="button" onClick={leaveCanvas} title="返回桌面" aria-label="返回桌面"><FiArrowLeft size={16} /></button>
      <button ref={galleryButtonRef} className="ghost-btn is-outline canvas-gallery-toggle" type="button"
        aria-label="画布廊" aria-expanded={galleryOpen} aria-haspopup="dialog" aria-controls={galleryId} title={'画布廊 · ' + title}
        disabled={shareBusy} onClick={() => {
          finishText();
          finishAnnotation();
          setShareOpen(false);
          onOpenGallery();
        }}><LuPanelRight size={15} /><span>{title}</span></button>
      <button className="ghost-btn is-outline canvas-share-button" disabled={shareBusy} type="button" onClick={() => invite ? setShareOpen(value => !value) : startShare()} title="实时共享画布"><FiShare2 size={14} /><span>{invite ? '共享中' : '实时共享'}</span></button>
    </div>

    <main className={`canvas-stage canvas-tool-${activeTool}`} ref={stageRef}
      style={{ '--grid-size': `${24 * view.zoom}px`, '--grid-x': `${view.x}px`, '--grid-y': `${view.y}px`, touchAction: editing || annotationDraft ? 'auto' : 'none' }}
      onPointerDown={handleStageDown} onPointerMove={handleStageMove} onPointerUp={handleStageUp} onPointerCancel={handleStageUp} onClick={placeAnnotationOnClick}
      onDragOver={event => event.preventDefault()}
      onDrop={event => { event.preventDefault(); const file = Array.from(event.dataTransfer.files).find(item => item.type.startsWith('image/')); if (file) addImage(file, screenToWorld(event.clientX, event.clientY)); }}>
      <svg className="canvas-svg" aria-label="无限画布绘图区">
        <g transform={'translate(' + view.x + ' ' + view.y + ') scale(' + view.zoom + ')'}>
          {elements.filter(element => !element.deleted && element.type === 'section').map(element => (
            <SectionFrame key={element.id} element={element} selected={selectedIds.includes(element.id)} showResize={selectedElements.length === 1}
              onPointerDown={event => handleElementDown(event, element)}
              onDoubleClick={event => { event.stopPropagation(); if (toolRef.current === 'select') editAnnotation(element); }}
              onResizePointerDown={event => handleResizeDown(event, element)}
            />
          ))}
          {elements.filter(element => !element.deleted && element.type !== 'section').map(element => (
            <CanvasElement key={element.id} element={element} selected={selectedIds.includes(element.id)} showResize={selectedElements.length === 1}
              editing={editingId === element.id || annotationDraft?.id === element.id}
              zoom={view.zoom} tasksEnabled={activeTool === 'select' && hasSynced}
              onToggleTask={index => toggleTask(element.id, index)}
              stickyEditor={{ draft: annotationDraft?.id === element.id ? annotationDraft : null, onChange: updateAnnotation, onFinish: finishAnnotation, taskControlRef }}
              onPointerDown={event => handleElementDown(event, element)}
              onResizePointerDown={event => handleResizeDown(event, element)}
              onDoubleClick={event => {
                event.stopPropagation();
                if (toolRef.current !== 'select') return;
                if (element.type === 'text') beginText(element);
                if (element.type === 'sticky') editAnnotation(element);
              }}
            />
          ))}
          {marquee && <rect className="canvas-marquee" x={marquee.x} y={marquee.y} width={marquee.w} height={marquee.h} pointerEvents="none" />}
          {sectionPreview && <rect className="canvas-section-preview" x={sectionPreview.x} y={sectionPreview.y}
            width={sectionPreview.w} height={sectionPreview.h} rx="11" vectorEffect="non-scaling-stroke" />}
        </g>
      </svg>
      {draftElement?.type === 'section' && (
        <SectionEditor draft={annotationDraft} x={view.x + draftElement.x * view.zoom} y={view.y + draftElement.y * view.zoom - 34}
          onChange={updateAnnotation} onFinish={finishAnnotation} />
      )}
      {editing && <div className="canvas-text-editor-shell" style={{ left: editingLeft, top: editingTop, width: editingWidth, fontFamily: fontFamily(editing.font), fontSize: (editing.fontSize || 28) * view.zoom, lineHeight: editing.lineHeight || 1.4, textAlign: editing.textAlign || 'left', color: themedInk(editing.color) }}>
        <span className="canvas-text-editor-measure" aria-hidden="true">{editText || '\u200b'}{editText.endsWith('\n') ? '\u200b' : ''}</span>
        <CanvasTaskEditor inputRef={editRef} taskControlRef={taskControlRef} className="canvas-text-editor" value={editText}
          label="编辑画布文字" placeholder="在这里写下想法…" onChange={setEditText} onFinish={finishText} />
      </div>}
      {!hasSynced && <div className="canvas-sync-wait"><strong>{status.state === 'error' ? '共享连接失败' : status.state === 'reconnecting' ? '正在重新连接' : '正在加入共享画布'}</strong><span>{status.message || '等待发起者保持画布打开并完成连接…'}</span>{['error', 'disconnected', 'decrypt-error'].includes(status.state) && <button onClick={retryShare}>重新连接</button>}</div>}
    </main>

    <aside className="canvas-toolbox" aria-label="画布工具">
      {PRIMARY_TOOLS.map(id => {
        const { label, Icon, key } = TOOLS.find(entry => entry.id === id);
        return <button key={id} type="button" className={'canvas-tool-btn' + (activeTool === id ? ' is-on' : '')} title={label + ' (' + key + (id === 'hand' ? ' / 空格' : '') + ')'} aria-label={label} aria-pressed={activeTool === id} onClick={() => selectTool(id)}><Icon size={17} /></button>;
      })}
      <button className="canvas-tool-btn canvas-more-toggle" type="button" title="更多画布工具" aria-label="更多画布工具" aria-expanded={moreTools} onClick={() => setMoreTools(value => !value)}>…</button>
      {moreTools && <div className="canvas-more-tools">
        {TOOLS.filter(entry => !PRIMARY_TOOLS.includes(entry.id)).map(({ id, label, Icon, key }) => (
          <button key={id} type="button" className={'canvas-tool-btn' + (activeTool === id ? ' is-on' : '')} title={label + ' (' + key + ')'} aria-label={label} aria-pressed={activeTool === id} onClick={() => { selectTool(id); setMoreTools(false); }}><Icon size={17} /></button>
        ))}
        <button className="canvas-tool-btn" type="button" title="插入图片" aria-label="插入图片" onClick={() => fileRef.current?.click()}><FiImage size={17} /></button>
      </div>}
      <input ref={fileRef} hidden type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={event => { if (event.target.files[0]) addImage(event.target.files[0]); event.target.value = ''; setMoreTools(false); }} />
    </aside>

    <div className="canvas-hud-top" aria-label="笔触与画布历史">
      <span className="canvas-hud-label">{propertyMode === 'sticky' ? '便签' : propertyMode === 'section' ? '分区' : '笔触'}</span>
      {isAnnotation ? (
        <AnnotationPalette type={propertyMode} value={propertyMode === 'sticky' ? annotationTone(selected?.tone, stickyTone) : annotationTone(selected?.tone, sectionTone)}
          onChange={selectAnnotationTone} />
      ) : PRIMARY_COLORS.map(color => (
        <button key={color} type="button" className={'swatch-btn' + ((selected?.color || (propertyMode === 'text' ? textColor : strokeColor)) === color ? ' is-on' : '')} style={{ background: themedInk(color) }} aria-label={color === CANVAS_COLORS[0] ? '随主题色' : '颜色 ' + color} title={color === CANVAS_COLORS[0] ? '随主题色' : color} onClick={() => selectColor(color)} />
      ))}
      <span className="v-sep" />
      <button className="ghost-btn" type="button" onClick={() => historyStep('undo')}>撤销</button>
      <button className="ghost-btn canvas-clear" type="button" onClick={clearCanvas}>清空</button>
    </div>

    {(selectedElements.length > 0 || !['select', 'hand'].includes(activeTool)) && <div className="canvas-properties" aria-label={propertyMode === 'multi' ? '多选操作' : propertyMode === 'text' ? '文字属性' : propertyMode === 'image' ? '图片属性' : propertyMode === 'sticky' ? '便签属性' : propertyMode === 'section' ? '分区属性' : '形状属性'}>
      <span className="canvas-properties-label">{propertyMode === 'multi' ? '已选 ' + selectedElements.length + ' 项' : propertyMode === 'text' ? '文字' : propertyMode === 'image' ? '图片' : propertyMode === 'sticky' ? '便签' : propertyMode === 'section' ? '分区' : '绘制'}</span>
      {(editing || draftElement?.type === 'sticky') && (
        <button className="ghost-btn canvas-task-format" type="button" aria-label="待办" title="切换当前行的待办格式 · Ctrl/⌘+Shift+Enter"
          onPointerDown={event => event.preventDefault()} onClick={() => taskControlRef.current?.formatLine()}>
          <LuListTodo size={14} />待办
        </button>
      )}
      {(propertyMode === 'text' || propertyMode === 'shape') && (
        <div className="canvas-colors" aria-label={propertyMode === 'text' ? '文字颜色' : '描边颜色'}>
          {CANVAS_COLORS.slice(1).map(color => (
            <button key={color} type="button" className={'swatch-btn' + ((selected?.color || (propertyMode === 'text' ? textColor : strokeColor)) === color ? ' is-on' : '')} style={{ background: themedInk(color) }} aria-label={'颜色 ' + color} title={color} onClick={() => selectColor(color)} />
          ))}
        </div>
      )}
      {propertyMode === 'text' && <>
        <label className="canvas-select-wrap"><span>字体</span><select aria-label="字体" value={selected?.font || font} onChange={event => { setFont(event.target.value); if (selected?.type === 'text') changeSelected({ font: event.target.value }); }}>{CANVAS_FONTS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        <label className="canvas-select-wrap"><span>字号</span><select aria-label="字号" value={selected?.fontSize || fontSize} onChange={event => { const value = Number(event.target.value); setFontSize(value); if (selected?.type === 'text') changeSelected({ fontSize: value }); }}><option value="20">20</option><option value="30">30</option><option value="42">42</option><option value="60">60</option></select></label>
        <label className="canvas-select-wrap"><span>行距</span><select aria-label="行距" value={selected?.lineHeight || lineHeight} onChange={event => { const value = Number(event.target.value); setLineHeight(value); if (selected?.type === 'text') changeSelected({ lineHeight: value }); }}><option value="1">1.0</option><option value="1.2">1.2</option><option value="1.4">1.4</option><option value="1.6">1.6</option><option value="1.8">1.8</option><option value="2">2.0</option></select></label>
        <div className="canvas-align-control" role="group" aria-label="文本对齐">{[{ value: 'left', label: '左对齐', Icon: FiAlignLeft }, { value: 'center', label: '居中对齐', Icon: FiAlignCenter }, { value: 'right', label: '右对齐', Icon: FiAlignRight }].map(({ value, label, Icon }) => <button key={value} className={(selected?.textAlign || textAlign) === value ? 'active' : ''} title={label} aria-label={label} aria-pressed={(selected?.textAlign || textAlign) === value} onClick={() => { setTextAlign(value); if (selected?.type === 'text') changeSelected({ textAlign: value }); }}><Icon /></button>)}</div>
        {selected?.type === 'text' && <label className="canvas-select-wrap canvas-width-control"><span>框宽</span><input aria-label="文字框宽度" type="number" min="80" step="10" value={Math.round(selected.wrapWidth || elementBounds(selected).w)} onChange={event => { const value = Number(event.target.value); if (value >= 80 && Number.isFinite(value)) changeSelected({ wrapWidth: value, fixedWidth: true }); }} /><span>px</span></label>}
      </>}
      {propertyMode === 'shape' && <label className="canvas-select-wrap"><span>线宽</span><select aria-label="线宽" value={selected?.strokeWidth || strokeWidth} onChange={event => { const value = Number(event.target.value); setStrokeWidth(value); if (selected && selected.type !== 'text' && selected.type !== 'image') changeSelected({ strokeWidth: value }); }}><option value="2">细</option><option value="3">标准</option><option value="6">粗</option></select></label>}
      {propertyMode === 'image' && <span className="canvas-properties-hint">拖动边角调整图片</span>}
      {isAnnotation && !selected && <span className="canvas-properties-hint">{ANNOTATION_TOOL_HINTS[propertyMode]}</span>}
      {selected?.type === 'section' && (
        <>
          <button className="ghost-btn" type="button" onClick={() => editAnnotation(selected)}>编辑分区</button>
          <span className="canvas-properties-hint">包含 {elementsToMove([selected]).length - 1} 项</span>
        </>
      )}
      {selected?.type === 'sticky' && <button className="ghost-btn" type="button" onClick={() => editAnnotation(selected)}>编辑便签</button>}
      {selectedElements.some(element => element.type !== 'section') && (
        <button className="ghost-btn canvas-section-action" type="button" onClick={sectionFromSelection} title="用虚线分区归类选中的内容"><LuScan size={13} />创建分区</button>
      )}
      {propertyMode === 'multi' && <span className="canvas-properties-hint">拖动任一元素可整体移动</span>}
      {selectedElements.length > 0 && <button className="canvas-delete" title="删除所选元素" onClick={deleteSelected}><FiTrash2 /></button>}
    </div>}

    <div className="canvas-hud-bottom-left"><span className={'canvas-connection-dot ' + status.state} /><span>{status.state === 'local' ? saveStatus + ' · 滚轮缩放 / 空格拖移' : statusText}</span></div>
    <div className="canvas-hud-bottom-right">
      <button className="icon-btn" type="button" title="重做 Ctrl+Y" aria-label="重做" onClick={() => historyStep('redo')}><FiRotateCw size={13} /></button>
      <button className="icon-btn" type="button" title="缩小" aria-label="缩小" onClick={() => zoomAt(.8, window.innerWidth / 2, window.innerHeight / 2)}><FiMinus size={15} /></button>
      <strong className="canvas-zoom-val">{Math.round(view.zoom * 100)}%</strong>
      <button className="icon-btn" type="button" title="放大" aria-label="放大" onClick={() => zoomAt(1.25, window.innerWidth / 2, window.innerHeight / 2)}><FiPlus size={15} /></button>
      <button className="icon-btn canvas-reset" type="button" title="重置视图" aria-label="重置视图" onClick={() => setViewState(DEFAULT_VIEW)}>1:1</button>
      <button className="icon-btn" type="button" title="适合全部内容" aria-label="适合全部内容" onClick={fitCanvas}><FiMaximize2 size={13} /></button>
    </div>

    {shareOpen && invite && <div className="canvas-share-popover"><div className="canvas-share-heading"><FiLink2 /><div><strong>一起画，同步此刻</strong><small>端到端加密 · 内容各自保存在浏览器</small></div><button onClick={() => setShareOpen(false)} title="关闭">×</button></div><p>将邀请链接发给对方。你需要保持此画布打开，对方才能实时加入。</p><div className="canvas-invite-row"><input readOnly value={inviteUrl(invite)} onFocus={event => event.target.select()} aria-label="共享邀请链接" /><button onClick={copyShare} title="复制邀请链接"><FiCopy /> 复制</button></div><span className="canvas-share-note">链接包含解密密钥，请只发给信任的人。关闭此画布后实时会话结束。</span>{['error', 'disconnected', 'decrypt-error'].includes(status.state) && <button className="canvas-retry-share" onClick={retryShare}>重新连接</button>}{isHost && <button className="canvas-stop-share" disabled={shareBusy} onClick={stopShare}>结束共享</button>}</div>}
    {notice && <div className="canvas-notice" role="status">{notice}</div>}
  </div>;
}
