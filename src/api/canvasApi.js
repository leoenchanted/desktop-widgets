import { v4 as uuidv4 } from 'uuid';
import { withWriteTransaction } from '../data/localDb';

export const DEFAULT_CANVAS_VIEW = { x: 0, y: 0, zoom: 1 };
export const CANVAS_TITLE_LIMIT = 60;
const DEFAULT_TITLE = '默认画布';
const LAST_CANVAS = 'lastCanvasId';
const STORES = ['canvases', 'settings'];

const isGuestBoard = id => id.startsWith('room:');
const personalBoards = records => records.filter(({ id }) => typeof id === 'string' && !isGuestBoard(id))
  .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')) || a.id.localeCompare(b.id));

function metadata({ id, title }) {
  return { id, title: typeof title === 'string' && title.trim() ? title : DEFAULT_TITLE };
}

function emptyBoard(title, id = 'canvas:' + uuidv4()) {
  const now = new Date().toISOString();
  return { id, title, elements: [], view: DEFAULT_CANVAS_VIEW, created_at: now, updated_at: now };
}

function rememberCanvas(settings, id) {
  return settings.put({ key: LAST_CANVAS, value: id, updated_at: new Date().toISOString() });
}

function requireBoard(board) {
  if (!board) throw new Error('这张画布已被删除');
  return board;
}

export function loadCanvasWorkspace(invite) {
  return withWriteTransaction(STORES, async ({ canvases, settings }) => {
    const records = await canvases.getAll();
    const boards = personalBoards(records);
    if (!boards.length) {
      const first = emptyBoard(DEFAULT_TITLE, 'main');
      boards.push(first);
      await canvases.put(first);
    }

    const host = invite && boards.find(board => board.shareRoom?.room === invite.room && board.shareRoom?.key === invite.key);
    if (invite && !host) {
      const id = 'room:' + invite.room;
      const board = records.find(row => row.id === id) || emptyBoard('共享画布', id);
      return { board, boards: boards.map(metadata), invite, isHost: false };
    }

    const previous = await settings.get(LAST_CANVAS);
    const board = host || boards.find(row => row.id === previous?.value) || boards[0];
    if (board.id !== previous?.value) await rememberCanvas(settings, board.id);
    return { board, boards: boards.map(metadata), invite, isHost: Boolean(host) };
  });
}

export function openCanvasBoard(id) {
  return withWriteTransaction(STORES, async ({ canvases, settings }) => {
    const board = requireBoard(await canvases.get(id));
    await rememberCanvas(settings, id);
    return board;
  });
}

export function createCanvasBoard() {
  return withWriteTransaction(STORES, async ({ canvases, settings }) => {
    const boards = personalBoards(await canvases.getAll());
    const titles = new Set(boards.map(board => metadata(board).title));
    let number = 2;
    while (titles.has('画布 ' + number)) number += 1;
    const board = emptyBoard('画布 ' + number);
    await canvases.put(board);
    await rememberCanvas(settings, board.id);
    return { board, boards: [...boards, board].map(metadata) };
  });
}

export function renameCanvasBoard(id, value) {
  const title = value.trim().slice(0, CANVAS_TITLE_LIMIT);
  if (!title) throw new Error('请输入画布名称');
  return withWriteTransaction(['canvases'], async ({ canvases }) => {
    const board = requireBoard(await canvases.get(id));
    await canvases.put({ ...board, title });
    return { id, title };
  });
}

export function deleteCanvasBoard(id, activeId) {
  return withWriteTransaction(STORES, async ({ canvases, settings }) => {
    const boards = personalBoards(await canvases.getAll());
    const index = boards.findIndex(board => board.id === id);
    if (index < 0) throw new Error('这张画布已被删除');
    boards.splice(index, 1);
    await canvases.delete(id);

    if (!boards.length) {
      const blank = emptyBoard(DEFAULT_TITLE);
      boards.push(blank);
      await canvases.put(blank);
    }
    const replacement = boards[Math.min(index, boards.length - 1)];
    const previous = await settings.get(LAST_CANVAS);
    if (activeId === id || !boards.some(board => board.id === previous?.value)) {
      await rememberCanvas(settings, replacement.id);
    }
    return { board: activeId === id ? replacement : null, boards: boards.map(metadata) };
  });
}

export function saveCanvasBoard(id, updates) {
  return withWriteTransaction(['canvases'], async ({ canvases }) => {
    const existing = await canvases.get(id);
    const board = existing || (isGuestBoard(id) ? emptyBoard('共享画布', id) : requireBoard(existing));
    await canvases.put({ ...board, ...updates, updated_at: new Date().toISOString() });
  });
}
