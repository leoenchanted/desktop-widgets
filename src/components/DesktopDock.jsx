import { Fragment, useEffect, useRef } from 'react';
import { FiGrid, FiSidebar, FiSearch, FiDownload, FiMoon, FiPenTool } from 'react-icons/fi';

export default function DesktopDock({ activeSection, onSection, onSearch, onBackup, onLock }) {
  const dockRef = useRef(null);
  useEffect(() => {
    const dock = dockRef.current;
    const icons = [...dock.querySelectorAll('.dock-icon')];
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let pointerX = 0;

    const move = (event) => {
      if (event.pointerType === 'touch' || reducedMotion.matches) return;
      pointerX = event.clientX;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const centers = icons.map(icon => {
          const { left, width } = icon.parentElement.getBoundingClientRect();
          return left + width / 2;
        });
        icons.forEach((icon, index) => {
          const strength = Math.max(0, 1 - Math.abs(pointerX - centers[index]) / 115) ** 2;
          icon.style.transform = 'translate3d(0,' + (-8 * strength) + 'px,0) scale(' + (1 + 0.34 * strength) + ')';
        });
      });
    };
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      icons.forEach(icon => icon.style.removeProperty('transform'));
    };
    dock.addEventListener('pointermove', move, { passive: true });
    dock.addEventListener('pointerleave', reset);
    reducedMotion.addEventListener('change', reset);
    return () => {
      reset();
      dock.removeEventListener('pointermove', move);
      dock.removeEventListener('pointerleave', reset);
      reducedMotion.removeEventListener('change', reset);
    };
  }, []);

  const actions = [
    { id: 'widgets', label: '组件区', Icon: FiGrid, action: () => onSection('widgets') },
    { id: 'work', label: '工作区', Icon: FiSidebar, action: () => onSection('work') },
    { id: 'canvas', label: '无限画布', Icon: FiPenTool, action: () => onSection('canvas') },
    { id: 'search', label: '命令面板', Icon: FiSearch, action: onSearch },
    { id: 'backup', label: '备份数据', Icon: FiDownload, action: onBackup },
    { id: 'lock', label: '回到锁屏', Icon: FiMoon, action: onLock },
  ];
  return (
    <div className="dock-wrap" data-module="DesktopDock">
      <nav className="dock" ref={dockRef} aria-label="桌面 Dock">
        {actions.map(({ id, label, Icon, action }) => (
          <Fragment key={id}>
            {id === 'search' && <span className="dock-sep" aria-hidden="true" />}
            <button className={'dock-item' + (activeSection === id ? ' is-active' : '')} type="button" aria-label={label} aria-current={activeSection === id ? 'page' : undefined} onClick={action}>
              <span className="dock-tip" aria-hidden="true">{label}{id === 'search' && ' ⌘K'}</span>
              <span className="dock-icon"><Icon size={18} strokeWidth={1.8} /></span>
              <span className="dock-dot" />
            </button>
          </Fragment>
        ))}
      </nav>
    </div>
  );
}
