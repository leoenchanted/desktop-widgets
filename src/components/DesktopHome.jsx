import { FiEdit3, FiCheckSquare, FiClock, FiPlus, FiSliders, FiGrid } from 'react-icons/fi';
import { useSettingsStore } from '../store/useSettingsStore';
import { usePomodoroStore } from '../store/usePomodoroStore';
import { useClock } from '../hooks/useClock';
import { useTodayTodos } from '../hooks/useTodayTodos';

export default function DesktopHome({ children, count, onOpenApp, onAdd, onArrange }) {
  const username = useSettingsStore(state => state.username);
  const isEditMode = useSettingsStore(state => state.isEditMode);
  const toggleEditMode = useSettingsStore(state => state.toggleEditMode);
  const duration = usePomodoroStore(state => state.durationMinutes);
  const openTasks = useTodayTodos().filter(item => !item.completed).length;
  const hour = useClock().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const actions = [
    { id: 'write', Icon: FiEdit3, label: '随手写写', description: '记录此刻' },
    { id: 'tasks', Icon: FiCheckSquare, label: '今日计划', description: openTasks + ' 项待办' },
    { id: 'focus', Icon: FiClock, label: '专注一下', description: duration + ' 分钟番茄钟' },
  ];

  return (
    <div data-module="DesktopHome">
      <div className="home-hero">
        <div>
          <div className="eyebrow">{greeting}</div>
          <h1><span>{username}</span>，让灵感有处安放。</h1>
          <p>写一点，做一点。按自己的节奏，过好今天。</p>
        </div>
        <div className="quick-actions" aria-label="快速开始">
          {actions.map(({ id, Icon, label, description }) => (
            <button className="quick-card" key={id} type="button" onClick={() => onOpenApp(id)}>
              <span className="quick-card-icon"><Icon size={16} /></span>
              <span><strong>{label}</strong><small>{description}</small></span>
            </button>
          ))}
        </div>
      </div>
      <div className="board-bar">
        <div className="board-bar-left"><h2>我的桌面组件</h2><span className="count-chip">{count} 个组件</span></div>
        <div className="board-bar-actions">
          <button className="ghost-btn is-outline" type="button" aria-pressed={isEditMode} onClick={toggleEditMode}><FiSliders size={13} />整理布局</button>
          <button className="ghost-btn is-primary" type="button" onClick={onAdd}><FiPlus size={13} />添加组件</button>
        </div>
      </div>
      {isEditMode && (
        <div className="edit-banner is-visible">
          <span>布局编辑中。拖动卡片调整顺序，点击右上角切换尺寸或移除。</span>
          <div className="board-bar-actions">
            {count > 1 && <button className="ghost-btn" type="button" onClick={onArrange} title="按尺寸整理布局"><FiGrid size={13} /></button>}
            <button className="ghost-btn is-primary" type="button" onClick={toggleEditMode}>完成整理</button>
          </div>
        </div>
      )}
      {count ? children : (
        <button className="surface-card empty-desktop" type="button" onClick={onAdd}><FiPlus size={22} />添加第一个组件</button>
      )}
      <footer className="home-footer">
        <span>只属于你的私人桌面 · 数据保存在本机浏览器</span>
        <span>按 <kbd>⌘</kbd> <kbd>K</kbd> 唤起命令面板 · 按 <kbd>T</kbd> 切换日夜</span>
      </footer>
    </div>
  );
}
