const TASK_PREFIX = /^- \[([ xX])\](?: (.*))?$/u;
const TYPED_TASK_PREFIX = /^- \[([ xX])\] /u;
const EDITOR_TASK = /^(.*)\u00a0([☐☑])$/u;

export function readCanvasTask(line) {
  const match = TASK_PREFIX.exec(line);
  return match ? { text: match[2] || '', checked: match[1] !== ' ' } : null;
}

export function readEditorTask(line) {
  const match = EDITOR_TASK.exec(line);
  return match ? { text: match[1] || '', checked: match[2] === '☑' } : null;
}

function canvasTaskLine(text, checked) {
  const prefix = checked ? '- [x]' : '- [ ]';
  return text ? prefix + ' ' + text : prefix;
}

export function editorTaskLine(text, checked = false) {
  return text + '\u00a0' + (checked ? '☑' : '☐');
}

export function toTaskEditorText(value) {
  return String(value || '').split('\n').map(line => {
    const task = readCanvasTask(line);
    return task ? editorTaskLine(task.text, task.checked) : line;
  }).join('\n');
}

export function fromTaskEditorText(value) {
  return value.split('\n').map(line => {
    const task = readEditorTask(line);
    return task ? canvasTaskLine(task.text, task.checked) : line;
  }).join('\n').trimEnd();
}

export function toggleCanvasTask(value, index) {
  const lines = String(value || '').split('\n');
  const task = readCanvasTask(lines[index] || '');
  if (!task) return value;
  lines[index] = canvasTaskLine(task.text, !task.checked);
  return lines.join('\n');
}

function lineAt(value, caret) {
  const start = caret ? value.lastIndexOf('\n', caret - 1) + 1 : 0;
  const breakAt = value.indexOf('\n', caret);
  const end = breakAt < 0 ? value.length : breakAt;
  return { start, end, line: value.slice(start, end) };
}

function replaceLine(value, { start, end }, line, caret) {
  return { value: value.slice(0, start) + line + value.slice(end), caret: start + caret };
}

export function normalizeTaskInput(value, caret) {
  let offset = 0;
  let nextCaret = caret;
  const lines = value.split('\n').map(line => {
    const prefix = TYPED_TASK_PREFIX.exec(line);
    const start = offset;
    offset += line.length + 1;
    if (!prefix) return line;
    const text = line.slice(prefix[0].length);
    const converted = editorTaskLine(text, prefix[1] !== ' ');
    if (caret > start + line.length) nextCaret += converted.length - line.length;
    else if (caret >= start) nextCaret -= Math.min(caret - start, prefix[0].length);
    return converted;
  });
  return { value: lines.join('\n'), caret: nextCaret };
}

export function taskCaret(value, caret) {
  const row = lineAt(value, caret);
  const task = readEditorTask(row.line);
  return task ? Math.min(caret, row.start + task.text.length) : caret;
}

export function formatEditorTask(value, caret) {
  const row = lineAt(value, caret);
  const task = readEditorTask(row.line);
  const text = task?.text ?? row.line;
  return replaceLine(value, row, task ? text : editorTaskLine(text), Math.min(caret - row.start, text.length));
}

export function toggleEditorTask(value, index) {
  const lines = value.split('\n');
  const task = readEditorTask(lines[index] || '');
  if (!task) return value;
  lines[index] = editorTaskLine(task.text, !task.checked);
  return lines.join('\n');
}

export function continueEditorTask(value, start, end) {
  const row = lineAt(value, start);
  const task = readEditorTask(row.line);
  if (!task || end > row.end) return null;
  if (!task.text.trim()) return replaceLine(value, row, '', 0);
  const before = editorTaskLine(task.text.slice(0, start - row.start), task.checked);
  const after = editorTaskLine(task.text.slice(end - row.start));
  return replaceLine(value, row, before + '\n' + after, before.length + 1);
}
