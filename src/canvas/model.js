import { editorTaskLine, readCanvasTask } from './tasks';

export const CANVAS_FONTS = [
  { label: '系统黑体', value: 'system', family: '"PingFang SC", "Microsoft YaHei UI", sans-serif' },
  { label: '思源宋体', value: 'noto-serif', family: '"Noto Serif SC", serif' },
  { label: '小薇体', value: 'xiaowei', family: '"ZCOOL XiaoWei", serif' },
  { label: '马善政', value: 'ma-shan', family: '"Ma Shan Zheng", cursive' },
  { label: 'Excalifont · 手绘', value: 'excalifont', family: '"Excalifont", "Ma Shan Zheng", cursive' },
  { label: 'Poppins · 英文', value: 'poppins', family: '"Poppins", "PingFang SC", "Microsoft YaHei UI", sans-serif' },
];

export const CANVAS_COLORS = ['#f6f7f5', '#bce8dd', '#a9d8f5', '#f3cda8', '#f3aeb1', '#f8e5a2', '#101c25'];
const CANVAS_ELEMENT_TYPES = new Set(['rect', 'ellipse', 'line', 'pen', 'text', 'image', 'sticky', 'section']);

export const ANNOTATION_TONES = [
  { id: 'honey', label: '蜂蜜黄', preview: '#ffda83' },
  { id: 'peach', label: '蜜桃粉', preview: '#ffc2ca' },
  { id: 'mint', label: '薄荷绿', preview: '#b8e7c6' },
  { id: 'sky', label: '晴空蓝', preview: '#b9dcfb' },
];

export const STICKY_MIN_SIZE = { w: 136, h: 108 };
export const SECTION_MIN_SIZE = { w: 144, h: 96 };

export function annotationTone(value, fallback = 'honey') {
  return ANNOTATION_TONES.some(tone => tone.id === value) ? value : fallback;
}

export function containsCanvasBounds(outer, inner) {
  return inner.x >= outer.x && inner.y >= outer.y
    && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
}

export function elementsInSections(elements, selection) {
  const boxes = selection.filter(element => element.type === 'section').map(elementBounds);
  if (!boxes.length) return selection;
  const selected = new Map(selection.map(element => [element.id, element]));
  for (const element of elements) {
    if (element.deleted || selected.has(element.id)) continue;
    const bounds = elementBounds(element);
    if (boxes.some(box => containsCanvasBounds(box, bounds))) selected.set(element.id, element);
  }
  return [...selected.values()];
}

export function isCanvasElement(element) {
  return Boolean(element && typeof element.id === 'string' && CANVAS_ELEMENT_TYPES.has(element.type));
}

export function fontFamily(value) {
  return CANVAS_FONTS.find(font => font.value === value)?.family || CANVAS_FONTS[0].family;
}

let measureContext;

function textMeasureContext(fontSize, font) {
  if (!measureContext) measureContext = document.createElement('canvas').getContext('2d');
  measureContext.font = `${fontSize}px ${fontFamily(font)}`;
  return measureContext;
}

export function wrapCanvasText(text, fontSize, font, maxWidth) {
  const paragraphs = String(text || '').split('\n');
  if (!maxWidth) return paragraphs;
  const context = textMeasureContext(fontSize, font);
  const lines = [];
  for (const paragraph of paragraphs) {
    let current = '';
    for (const chunk of paragraph.match(/\S+(?:\u00a0\S+)*|\s+/gu) || []) {
      if (context.measureText(current + chunk).width <= maxWidth) {
        current += chunk;
        continue;
      }
      if (current) lines.push(current);
      if (context.measureText(chunk).width <= maxWidth) {
        current = chunk;
        continue;
      }
      current = '';
      for (const char of Array.from(chunk)) {
        if (current && context.measureText(current + char).width > maxWidth) {
          lines.push(current);
          current = char;
        } else current += char;
      }
    }
    lines.push(current);
  }
  return lines;
}

export function compareVersion(a, b) {
  if (!b) return 1;
  if (!a) return -1;
  if (a[0] !== b[0]) return a[0] - b[0];
  return String(a[1]).localeCompare(String(b[1]));
}

export function mergeElements(current, incoming) {
  const map = new Map(current.map(element => [element.id, element]));
  for (const element of incoming) {
    if (!isCanvasElement(element)) continue;
    if (compareVersion(element.version, map.get(element.id)?.version) > 0) map.set(element.id, element);
  }
  return Array.from(map.values());
}

export function layoutCanvasText(element) {
  const fontSize = element.fontSize || 28;
  const lineStep = fontSize * (element.lineHeight || 1.4);
  const context = textMeasureContext(fontSize, element.font);
  const lines = String(element.text || '').split('\n').flatMap((paragraph, index) => {
    const task = readCanvasTask(paragraph);
    const source = task ? editorTaskLine(task.text, task.checked) : paragraph;
    const rows = wrapCanvasText(source, fontSize, element.font, element.wrapWidth);
    return rows.map((row, rowIndex) => {
      const width = context.measureText(row || ' ').width;
      if (!task || rowIndex !== rows.length - 1) return { text: row, width, checked: task?.checked };
      const markerWidth = context.measureText(row.slice(-1)).width;
      return { text: row.slice(0, -1).trimEnd(), width, markerWidth, checked: task.checked, task: { ...task, index } };
    });
  });
  const naturalWidth = lines.reduce((width, line) => Math.max(width, line.width), 80);
  return { x: element.x, y: element.y, w: element.wrapWidth || naturalWidth, h: lines.length * lineStep, fontSize, lineStep, lines };
}

export function elementBounds(element) {
  if (element.type === 'text') return layoutCanvasText(element);
  if (element.type === 'pen') {
    const xs = element.points?.map(point => point[0]) || [element.x];
    const ys = element.points?.map(point => point[1]) || [element.y];
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(1, Math.max(...xs) - Math.min(...xs)), h: Math.max(1, Math.max(...ys) - Math.min(...ys)) };
  }
  return { x: Math.min(element.x, element.x + (element.w || 0)), y: Math.min(element.y, element.y + (element.h || 0)), w: Math.abs(element.w || 0), h: Math.abs(element.h || 0) };
}

export function translated(element, dx, dy) {
  if (element.type === 'pen') return { ...element, points: element.points.map(([x, y]) => [x + dx, y + dy]), x: element.x + dx, y: element.y + dy };
  return { ...element, x: element.x + dx, y: element.y + dy };
}
