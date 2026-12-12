
import { useLayoutEffect, useRef } from 'react';
import { FiCloud, FiHeart, FiLayers, FiSmile, FiSun } from 'react-icons/fi';
import { ANNOTATION_TONES, annotationTone, elementBounds } from '../canvas/model';

const stickerIcons = { honey: FiSmile, peach: FiHeart, mint: FiSun, sky: FiCloud };

export function AnnotationPalette({ type, value, onChange }) {
  const label = type === 'sticky' ? '便签颜色' : '分区颜色';
  return (
    <div className="canvas-annotation-palette" role="group" aria-label={label}>
      {ANNOTATION_TONES.map(tone => (
        <button
          key={tone.id}
          type="button"
          className={'swatch-btn' + (tone.id === value ? ' is-on' : '')}
          style={{ backgroundColor: tone.preview }}
          title={tone.label}
          aria-label={label + ' · ' + tone.label}
          aria-pressed={tone.id === value}
          onClick={() => onChange(tone.id)}
        />
      ))}
    </div>
  );
}

export function StickyNote({ element, draft, onChange, onFinish, zoom }) {
  const inputRef = useRef(null);
  const { x, y, w, h } = elementBounds(element);
  const height = draft?.h ?? h;
  const text = draft?.text ?? element.text ?? '';
  const isEditing = Boolean(draft);
  const minimumHeight = draft?.minH ?? h;
  const tone = annotationTone(element.tone);
  const Sticker = stickerIcons[tone];

  useLayoutEffect(() => {
    if (isEditing) inputRef.current?.focus({ preventScroll: true });
  }, [isEditing]);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const chromeHeight = height - input.clientHeight;
    const viewportBottom = window.innerHeight - 172;
    const maxHeight = Math.max(minimumHeight, Math.min(460, (viewportBottom - input.getBoundingClientRect().top) / zoom + chromeHeight));
    input.style.flex = '0 0 0px';
    const fitHeight = Math.min(maxHeight, Math.max(minimumHeight, input.scrollHeight + chromeHeight));
    input.style.removeProperty('flex');
    if (Math.abs(fitHeight - height) > 2) onChange({ h: Math.ceil(fitHeight) });
  }, [height, minimumHeight, onChange, text, zoom]);

  return (
    <foreignObject x={x} y={y} width={w} height={height} data-canvas-sticky>
      <div className="canvas-sticky-paper" data-tone={tone}>
        <div className="canvas-sticky-tape" aria-hidden="true" />
        <div className="canvas-sticky-stamp" aria-hidden="true"><Sticker size={19} strokeWidth={1.8} /></div>
        {isEditing ? (
          <textarea
            ref={inputRef}
            className="canvas-sticky-text"
            aria-label="编辑便签"
            placeholder="写下一点想法…"
            maxLength={2400}
            value={text}
            onChange={event => onChange({ text: event.target.value })}
            onBlur={onFinish}
            onPointerDown={event => event.stopPropagation()}
            onDoubleClick={event => event.stopPropagation()}
            onWheel={event => event.stopPropagation()}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey))) {
                event.preventDefault();
                onFinish();
              }
            }}
            spellCheck={false}
          />
        ) : (
          <div
            className={'canvas-sticky-text' + (text ? '' : ' is-empty')}
            onWheel={event => {
              if (event.currentTarget.scrollHeight > event.currentTarget.clientHeight && !event.ctrlKey && !event.metaKey) event.stopPropagation();
            }}
          >{text || '双击写便签'}</div>
        )}
      </div>
    </foreignObject>
  );
}

export function SectionFrame({ element, selected, showResize, onPointerDown, onDoubleClick, onResizePointerDown }) {
  const { x, y, w, h } = elementBounds(element);
  const title = element.title || '未命名分区';
  const note = element.note || '';

  return (
    <g className={'canvas-section' + (selected ? ' is-selected' : '')} data-canvas-section data-element-id={element.id} data-tone={annotationTone(element.tone, 'sky')}
      onPointerDown={onPointerDown} onDoubleClick={onDoubleClick}>
      <rect className="canvas-section-outline" x={x} y={y} width={w} height={h} rx="11" vectorEffect="non-scaling-stroke" />
      <rect className="canvas-section-hit" x={x} y={y} width={w} height={h} rx="11" vectorEffect="non-scaling-stroke" />
      <foreignObject className="canvas-section-label" x={x} y={y - 45} width={Math.min(w, 400)} height="46">
        <div className="canvas-section-chip" title={note || title}>
          <span className="canvas-section-icon" aria-hidden="true"><FiLayers size={14} /></span>
          <span className="canvas-section-copy">
            <strong>{title}</strong>
            {note && <span>{note}</span>}
          </span>
        </div>
      </foreignObject>
      {selected && showResize && <rect className="canvas-resize-handle" x={x + w - 5} y={y + h - 5} width="12" height="12" rx="3"
        aria-label="调整分区大小" onPointerDown={onResizePointerDown} />}
    </g>
  );
}

export function SectionEditor({ draft, x, y, onChange, onFinish }) {
  const titleRef = useRef(null);

  useLayoutEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
    titleRef.current?.select();
  }, [draft.id]);

  return (
    <form
      className="canvas-section-editor"
      aria-label="编辑分区"
      style={{ '--section-editor-x': x + 'px', '--section-editor-y': y + 'px' }}
      onPointerDown={event => event.stopPropagation()}
      onSubmit={event => { event.preventDefault(); onFinish(); }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) onFinish(); }}
      onKeyDown={event => {
        if (!event.nativeEvent.isComposing && event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onFinish();
        }
      }}
    >
      <label>分区名称
        <input ref={titleRef} aria-label="分区名称" value={draft.title} placeholder="例如：项目资产" maxLength={64}
          onChange={event => onChange({ title: event.target.value })} />
      </label>
      <label>备注
        <textarea aria-label="分区备注" value={draft.note} placeholder="这个区域里放什么？" maxLength={420}
          onChange={event => onChange({ note: event.target.value })} />
      </label>
      <button className="ghost-btn is-primary" type="submit">完成</button>
    </form>
  );
}
