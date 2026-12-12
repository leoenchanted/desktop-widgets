import { useEffect, useRef, useState } from 'react';
import { FiMaximize2, FiX } from 'react-icons/fi';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

export default function SortableItem({ widget, config, isEditMode, onRemove, onResize }) {
  const { i: id, w, h, type } = widget;
  const { component: Component, defaultW, minW, minH, maxW, maxH, columns } = config;
  const span = Math.max(2, Math.min(12, columns + 2 * (w - defaultW)));
  const [resizing, setResizing] = useState(false);
  const resizeCleanup = useRef(null);
  useEffect(() => () => resizeCleanup.current?.(), []);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: !isEditMode || resizing,
  });

  const cycleSize = () => {
    if (matchMedia('(max-width: 820px)').matches) {
      onResize(id, { w, h: h < maxH ? h + 1 : minH });
    } else {
      onResize(id, { w: w < maxW ? w + 1 : minW, h });
    }
  };

  const startResize = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setResizing(true);
    const { clientX, clientY } = event;
    const card = event.currentTarget.closest('.widget-item');
    const grid = getComputedStyle(card.parentElement);
    const columnStep = (Number.parseFloat(grid.gridTemplateColumns) + Number.parseFloat(grid.columnGap)) * 2;
    const rowStep = Number.parseFloat(grid.gridAutoRows) + Number.parseFloat(grid.rowGap);
    const move = (pointer) => {
      const nextW = Math.max(minW, Math.min(maxW, w + Math.round((pointer.clientX - clientX) / columnStep)));
      const nextH = Math.max(minH, Math.min(maxH, h + Math.round((pointer.clientY - clientY) / rowStep)));
      onResize(id, { w: nextW, h: nextH });
    };
    const finish = () => {
      resizeCleanup.current?.();
      resizeCleanup.current = null;
      setResizing(false);
    };
    resizeCleanup.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  return (
    <article
      ref={setNodeRef}
      className={['surface-card widget-item', type === 'image' && 'is-photo', isDragging && 'is-dragging'].filter(Boolean).join(' ')}
      data-widget={type}
      style={{ '--widget-span': span, '--widget-rows': h, transform: CSS.Translate.toString(transform), transition: isDragging ? undefined : transition }}
      {...(isEditMode ? attributes : {})}
      {...(isEditMode ? listeners : {})}
    >
      <div className="widget-body" inert={isEditMode || undefined}>
        <Component widget={widget} widgetId={id} />
      </div>
      {isEditMode && (
        <>
          <div className="widget-edit-controls" onPointerDown={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
            <button className="widget-ctrl-btn" type="button" title="切换组件尺寸" aria-label="切换组件尺寸" onClick={cycleSize}><FiMaximize2 size={13} /></button>
            <button className="widget-ctrl-btn is-danger" type="button" title="删除组件" aria-label="删除组件" onClick={() => onRemove(id)}><FiX size={15} /></button>
          </div>
          <button className="widget-resize-grip" type="button" title="拖拽调整大小" aria-label="拖拽调整大小" onPointerDown={startResize} />
        </>
      )}
    </article>
  );
}
