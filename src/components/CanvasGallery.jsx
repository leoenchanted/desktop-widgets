import { useEffect, useId, useRef, useState } from 'react';
import { FiCheck, FiEdit2, FiPlus, FiTrash2, FiX } from 'react-icons/fi';
import { LuPanelRight, LuShapes } from 'react-icons/lu';
import { CANVAS_TITLE_LIMIT } from '../api/canvasApi';

export default function CanvasGallery({ id, open, busy, error, boards, activeId, onClose, onOpenBoard, onCreate, onRename, onDelete }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const createRef = useRef(null);
  const editRef = useRef(null);
  const cancelDeleteRef = useRef(null);
  const actionRef = useRef(null);
  const [edit, setEdit] = useState(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && !dialog.open) {
      dialog.showModal();
      createRef.current?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (edit?.mode === 'rename') editRef.current?.select();
    if (edit?.mode === 'delete') cancelDeleteRef.current?.focus();
  }, [edit?.id, edit?.mode]);

  const cancelEdit = () => {
    setEdit(null);
    requestAnimationFrame(() => {
      const previous = actionRef.current;
      if (previous?.isConnected) previous.focus();
      else createRef.current?.focus();
    });
  };

  const close = () => {
    if (busy) return;
    setEdit(null);
    onClose();
  };

  const editBoard = (event, board, mode) => {
    actionRef.current = event.currentTarget;
    setEdit({ id: board.id, title: board.title, mode });
  };

  const submitRename = async event => {
    event.preventDefault();
    if (await onRename(edit.id, edit.title)) cancelEdit();
  };

  const confirmDelete = async () => {
    if (await onDelete(edit.id)) cancelEdit();
  };

  return (
    <dialog ref={dialogRef} id={id} className="canvas-gallery" role="dialog" aria-modal={open || undefined} aria-labelledby={titleId}
      onCancel={event => {
        event.preventDefault();
        if (busy) return;
        if (edit) cancelEdit();
        else close();
      }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientY < bounds.top) close();
      }}>
      <header className="canvas-gallery-heading">
        <LuPanelRight size={21} aria-hidden="true" />
        <div><h2 id={titleId}>画布廊</h2><p>{boards.length} 张本地画布</p></div>
        <button className="icon-btn" type="button" aria-label="关闭画布廊" onClick={close} disabled={busy}><FiX size={18} /></button>
      </header>
      <div className="canvas-gallery-content glass-scrollbar">
        <button ref={createRef} type="button" className="canvas-gallery-create" onClick={async () => { if (await onCreate()) setEdit(null); }} disabled={busy}>
          <FiPlus size={17} />新建画布
        </button>
        <ul className="canvas-gallery-list" aria-label="本地画布">
          {boards.map(board => {
            const active = board.id === activeId;
            return (
              <li className={'canvas-gallery-item' + (active ? ' is-current' : '')} key={board.id}>
                <div className="canvas-gallery-row">
                  {edit?.id === board.id && edit.mode === 'rename' ? (
                    <form className="canvas-gallery-rename" onSubmit={submitRename}>
                      <input ref={editRef} aria-label="画布名称" maxLength={CANVAS_TITLE_LIMIT} required value={edit.title}
                        onChange={event => setEdit({ ...edit, title: event.target.value })} disabled={busy} />
                      <button type="submit" className="icon-btn" aria-label="保存名称" title="保存名称" disabled={busy || !edit.title.trim()}><FiCheck size={16} /></button>
                      <button type="button" className="icon-btn" aria-label="取消重命名" title="取消重命名" disabled={busy} onClick={cancelEdit}><FiX size={16} /></button>
                    </form>
                  ) : (
                    <>
                      <button className="canvas-gallery-open" type="button" aria-current={active ? 'true' : undefined} disabled={busy}
                        onClick={async () => {
                          if (active) close();
                          else if (await onOpenBoard(board.id)) setEdit(null);
                        }}>
                        <span className="canvas-gallery-thumbnail" aria-hidden="true"><LuShapes size={17} /></span>
                        <span className="canvas-gallery-caption"><strong title={board.title}>{board.title}</strong>{active && <small>当前画布</small>}</span>
                      </button>
                      <div className="canvas-gallery-actions">
                        <button type="button" className="icon-btn" aria-label={'重命名 ' + board.title} title="重命名"
                          disabled={busy} onClick={event => editBoard(event, board, 'rename')}><FiEdit2 size={14} /></button>
                        <button type="button" className="icon-btn canvas-gallery-trash" aria-label={'删除 ' + board.title} title="删除画布"
                          disabled={busy} onClick={event => editBoard(event, board, 'delete')}><FiTrash2 size={15} /></button>
                      </div>
                    </>
                  )}
                </div>
                {edit?.id === board.id && edit.mode === 'delete' && (
                  <div className="canvas-gallery-confirm">
                    <p>删除后将无法撤销。{boards.length === 1 && '画布廊会保留一张新的空白画布。'}</p>
                    <button ref={cancelDeleteRef} type="button" className="ghost-btn" disabled={busy} onClick={cancelEdit}>取消</button>
                    <button type="button" className="ghost-btn canvas-gallery-confirm-delete" disabled={busy} onClick={confirmDelete}>确认删除</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {error && <p className="canvas-gallery-error" role="alert">{error}</p>}
      </div>
    </dialog>
  );
}
