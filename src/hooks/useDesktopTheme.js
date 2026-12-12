import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useSettingsStore } from '../store/useSettingsStore';

export function useDesktopTheme() {
  const theme = useSettingsStore(state => state.theme);
  const transitionRef = useRef(null);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute(
      'content',
      theme === 'dark' ? '#0b0c0f' : '#f5f4f0',
    );
  }, [theme]);

  const toggleTheme = useCallback((event) => {
    const { theme: current, setTheme } = useSettingsStore.getState();
    const next = current === 'dark' ? 'light' : 'dark';
    transitionRef.current?.skipTransition();

    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTheme(next);
      return;
    }

    const button = document.querySelector('[data-theme-toggle]')?.getBoundingClientRect();
    const clicked = event?.type === 'click' && event.detail > 0;
    const x = clicked ? event.clientX : (button ? button.left + button.width / 2 : innerWidth - 55);
    const y = clicked ? event.clientY : (button ? button.top + button.height / 2 : 29);
    const radius = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)));
    const transition = document.startViewTransition(() => flushSync(() => setTheme(next)));
    transitionRef.current = transition;
    transition.ready.then(() => {
      document.documentElement.animate({
        clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'],
      }, {
        duration: 480,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        pseudoElement: '::view-transition-new(root)',
      });
    }).catch(() => {});
    transition.finished.finally(() => {
      if (transitionRef.current === transition) transitionRef.current = null;
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.defaultPrevented || event.repeat || event.isComposing ||
          event.ctrlKey || event.metaKey || event.altKey || event.key.toLowerCase() !== 't' ||
          (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]'))) return;
      toggleTheme();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [toggleTheme]);

  return { theme, toggleTheme };
}
