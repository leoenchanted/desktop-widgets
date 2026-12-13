import { Fragment, useCallback, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { continueEditorTask, formatEditorTask, normalizeTaskInput, readCanvasTask, readEditorTask, taskCaret, toggleEditorTask } from '../canvas/tasks';

const preventCanvasInteraction = event => event.stopPropagation();
const taskLabel = text => text.trim() || '空白待办';

function TaskMark({ checked }) {
  return <>
    <rect className="canvas-task-box" x="2.25" y="2.25" width="15.5" height="15.5" rx="3.2" />
    {checked && <path className="canvas-task-ink" d="M 2.8 10.2 Q 5.05 10.1 7.8 15.15 Q 11.85 8.1 19.25 3.0" />}
  </>;
}

function TaskButton({ text, checked, enabled, editing, onToggle }) {
  return (
    <span className="canvas-task-marker">
      <span aria-hidden="true">{checked ? '☑' : '☐'}</span>
      <button type="button" className="canvas-task-button" role="checkbox" aria-label={taskLabel(text)}
        aria-checked={checked} disabled={!enabled} onDoubleClick={preventCanvasInteraction}
        onPointerDown={event => {
          if (!enabled || event.button !== 0) return;
          event.stopPropagation();
          if (editing) event.preventDefault();
        }}
        onClick={event => { event.stopPropagation(); onToggle(); }}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><TaskMark checked={checked} /></svg>
      </button>
    </span>
  );
}

export function SvgTaskButton({ x, y, size, hitWidth, hitHeight, task, enabled, onToggle }) {
  return (
    <g className="canvas-task-svg-button" role="checkbox" aria-checked={task.checked}
      aria-label={taskLabel(task.text)} aria-disabled={enabled ? undefined : true} tabIndex={enabled ? 0 : undefined}
      onPointerDown={event => { if (enabled && event.button === 0) event.stopPropagation(); }}
      onDoubleClick={preventCanvasInteraction}
      onClick={event => { if (enabled) { event.stopPropagation(); onToggle(); } }}
      onKeyDown={event => {
        if (!enabled || ![' ', 'Enter'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) onToggle();
      }}>
      <rect className="canvas-task-hit" x={x - hitWidth / 2} y={y - hitHeight / 2} width={hitWidth} height={hitHeight}
        rx={3} fill="transparent" />
      <svg x={x - size / 2} y={y - size / 2} width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" overflow="visible">
        <TaskMark checked={task.checked} />
      </svg>
    </g>
  );
}

export function CanvasTaskLines({ value, editing = false, enabled = true, onToggle }) {
  const parse = editing ? readEditorTask : readCanvasTask;
  return value.split('\n').map((line, index) => {
    const task = parse(line);
    return (
      <Fragment key={index}>
        {index > 0 && '\n'}
        {task ? (
          <>
            <span className={task.checked ? 'canvas-task-done' : undefined} aria-hidden={editing || undefined}>{task.text}</span>
            {'\u00a0'}
            <TaskButton text={task.text} checked={task.checked} enabled={enabled} editing={editing} onToggle={() => onToggle(index)} />
          </>
        ) : <span aria-hidden={editing || undefined}>{line || '\u200b'}</span>}
      </Fragment>
    );
  });
}

export function CanvasTaskEditor({ inputRef, taskControlRef, className, value, onChange, onFinish, placeholder, label, maxLength }) {
  const mirrorRef = useRef(null);
  const nextSelection = useRef(null);
  const [composing, setComposing] = useState(false);
  const showTasks = !composing && value.split('\n').some(readEditorTask);

  const syncMirror = useCallback(() => {
    const mirror = mirrorRef.current;
    const input = inputRef.current;
    if (!mirror || !input) return;
    mirror.style.width = input.clientWidth + 'px';
    mirror.scrollTop = input.scrollTop;
  }, [inputRef]);

  useLayoutEffect(() => {
    const selection = nextSelection.current;
    if (selection) {
      inputRef.current?.setSelectionRange(...selection);
      nextSelection.current = null;
    }
    syncMirror();
  });

  useLayoutEffect(() => {
    if (!showTasks) return undefined;
    const observer = new ResizeObserver(syncMirror);
    observer.observe(inputRef.current);
    return () => observer.disconnect();
  }, [showTasks, inputRef, syncMirror]);

  const applyEdit = (edit, focus = false) => {
    if (!edit || (maxLength && edit.value.length > maxLength)) return;
    const input = inputRef.current;
    if (focus) input.focus({ preventScroll: true });
    if (edit.value === value) {
      input.setSelectionRange(edit.caret, edit.caret);
      return;
    }
    nextSelection.current = [edit.caret, edit.caret];
    onChange(edit.value);
  };

  const formatLine = () => {
    const input = inputRef.current;
    if (!input) return;
    applyEdit(formatEditorTask(input.value, input.selectionStart), true);
  };

  useImperativeHandle(taskControlRef, () => ({ formatLine }));

  const handleChange = event => {
    const input = event.currentTarget;
    if (event.nativeEvent.isComposing) {
      onChange(input.value);
      return;
    }
    const caret = input.selectionStart;
    if (event.nativeEvent.inputType === 'insertLineBreak' && input.value[caret - 1] === '\n') {
      const withoutBreak = input.value.slice(0, caret - 1) + input.value.slice(caret);
      const continued = continueEditorTask(withoutBreak, caret - 1, caret - 1);
      if (continued) { applyEdit(continued); return; }
    }
    const normalized = normalizeTaskInput(input.value, caret);
    if (normalized.value !== input.value) applyEdit(normalized);
    else onChange(input.value);
  };

  const handleKeyDown = event => {
    if (event.nativeEvent.isComposing) return;
    const modified = event.ctrlKey || event.metaKey;
    if (event.key === 'Escape' || (modified && event.key === 'Enter')) {
      event.preventDefault();
      event.stopPropagation();
      if (modified && event.shiftKey && event.key === 'Enter') formatLine();
      else onFinish();
      return;
    }
    if (event.key !== 'Enter' || event.shiftKey || event.altKey) return;
    const input = event.currentTarget;
    const continued = continueEditorTask(input.value, input.selectionStart, input.selectionEnd);
    if (!continued || (maxLength && continued.value.length > maxLength)) return;
    event.preventDefault();
    applyEdit(continued);
  };

  return (
    <div className="canvas-task-editor" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) onFinish();
    }}>
      <textarea ref={inputRef} className={className + (showTasks ? ' displays-task-mirror' : '')}
        value={value} placeholder={placeholder} aria-label={label} maxLength={maxLength}
        onChange={handleChange} onKeyDown={handleKeyDown} onScroll={syncMirror}
        onSelect={event => {
          const input = event.currentTarget;
          if (input.selectionStart !== input.selectionEnd) return;
          const caret = taskCaret(input.value, input.selectionStart);
          if (caret !== input.selectionStart) input.setSelectionRange(caret, caret);
        }}
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={event => {
          setComposing(false);
          const input = event.currentTarget;
          const normalized = normalizeTaskInput(input.value, input.selectionStart);
          if (normalized.value !== input.value) applyEdit(normalized);
        }}
        onPointerDown={preventCanvasInteraction} onDoubleClick={preventCanvasInteraction} onWheel={preventCanvasInteraction} spellCheck={false} />
      {showTasks && (
        <div ref={mirrorRef} className="canvas-task-mirror">
          <CanvasTaskLines value={value} editing onToggle={index => {
            const input = inputRef.current;
            nextSelection.current = [input.selectionStart, input.selectionEnd];
            onChange(toggleEditorTask(value, index));
          }} />
        </div>
      )}
    </div>
  );
}
