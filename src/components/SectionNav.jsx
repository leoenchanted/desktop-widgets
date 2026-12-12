import { useLayoutEffect, useRef } from 'react';
import { FiGrid, FiSidebar, FiPenTool } from 'react-icons/fi';

const sections = [
  { id: 'widgets', label: '组件区', Icon: FiGrid },
  { id: 'work', label: '工作区', Icon: FiSidebar },
  { id: 'canvas', label: '无限画布', Icon: FiPenTool },
];

export default function SectionNav({ activeSection, onSelect }) {
  const navRef = useRef(null);
  const pillRef = useRef(null);
  const previous = useRef(null);

  useLayoutEffect(() => {
    const nav = navRef.current;
    const pill = pillRef.current;
    const button = nav.querySelector('[aria-pressed="true"]');
    if (!button) return undefined;

    const update = (animated) => {
      const left = button.offsetLeft - 3;
      const width = button.offsetWidth;
      const old = previous.current;
      previous.current = { left, width };
      pill.getAnimations().forEach(animation => animation.cancel());
      pill.style.width = width + 'px';
      pill.style.transform = 'translate3d(' + left + 'px,0,0)';
      if (animated && old && old.left !== left && width && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        pill.animate([
          { transform: 'translate3d(' + old.left + 'px,0,0) scaleX(' + old.width / width + ')' },
          { transform: 'translate3d(' + left + 'px,0,0)' },
        ], { duration: 340, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      }
    };
    update(true);
    const size = new ResizeObserver(() => {
      if (button.offsetWidth !== previous.current?.width || button.offsetLeft - 3 !== previous.current?.left) update(false);
    });
    size.observe(nav);
    size.observe(button);
    return () => size.disconnect();
  }, [activeSection]);

  return (
    <nav className="segment-nav" ref={navRef} data-module="SectionNav" aria-label="主空间切换">
      <span className="segment-pill" ref={pillRef} aria-hidden="true" />
      {sections.map(({ id, label, Icon }) => (
        <button className="segment-btn" key={id} type="button" onClick={() => onSelect(id)} aria-pressed={activeSection === id}>
          <Icon size={14} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
