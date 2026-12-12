import { FiMoon, FiSearch, FiSun } from 'react-icons/fi';
import { IoColorPaletteOutline } from 'react-icons/io5';
import { useSettingsStore } from '../store/useSettingsStore';
import { useClock } from '../hooks/useClock';
import AmbientPlayer from './AmbientPlayer';
import SectionNav from './SectionNav';

export default function Header({ activeSection, onSelect, onLaunchpad, onOpenWallpaper, onSearch, theme, onToggleTheme }) {
  const username = useSettingsStore(state => state.username);
  const setUsername = useSettingsStore(state => state.setUsername);
  const now = useClock();
  const date = now.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' });
  const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const ThemeIcon = theme === 'dark' ? FiMoon : FiSun;

  return (
    <header className="menubar app-header" data-module="Header">
      <div className="menubar-left">
        <button className="brand-btn" type="button" onClick={onLaunchpad} title="应用启动台">
          <span className="brand-mark">d.</span><span className="brand-name">desktop</span>
        </button>
        <span className="v-sep" />
        <input className="user-input" value={username} onChange={event => setUsername(event.target.value)} aria-label="桌面用户名" title="点击修改名称" spellCheck={false} maxLength={32} />
        <span className="status-dot-pill"><i />本地运行</span>
      </div>
      <SectionNav activeSection={activeSection} onSelect={onSelect} />
      <div className="menubar-right app-header-actions">
        <AmbientPlayer />
        <time className="menu-clock"><span>{date}</span><strong>{time}</strong></time>
        <button className="icon-btn" type="button" data-theme-toggle onClick={onToggleTheme} title="切换日间/夜间模式 (T)" aria-label="切换日间或夜间模式"><ThemeIcon size={16} /></button>
        <button className="icon-btn" type="button" onClick={onOpenWallpaper} title="氛围与壁纸" aria-label="氛围与壁纸"><IoColorPaletteOutline size={17} /></button>
        <button className="icon-btn" type="button" onClick={onSearch} title="命令面板 (⌘K)" aria-label="打开命令面板"><FiSearch size={15} /></button>
      </div>
    </header>
  );
}
