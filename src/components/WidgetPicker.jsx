import { AVAILABLE_WIDGETS } from '../config/widgetRegistry';

const descriptions = {
  clock: '大字实时时钟与日期',
  calendar: '简洁的月视图日历',
  quote: '衬线体灵感句子，随时切换',
  horoscope: '十二星座专注与灵感指数',
  image: '展示本地照片或网络图片',
  'todo-mini': '同步工作区未完成事项',
};

export default function WidgetPicker({ onAdd }) {
  return (
    <div className="catalog-grid">
      {AVAILABLE_WIDGETS.map(widget => (
        <button className="quick-card catalog-item" type="button" key={widget.id} onClick={() => onAdd(widget)}>
          <span><strong>{widget.name}</strong><small>{descriptions[widget.id]}</small></span>
          <span className="count-chip">+ 添加</span>
        </button>
      ))}
    </div>
  );
}
