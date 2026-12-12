import { useEffect } from 'react';

export function useCardSheen() {
  useEffect(() => {
    if (!matchMedia('(any-hover: hover) and (any-pointer: fine)').matches) return;
    let frame = 0;
    let card;
    let point;

    const updateSheen = (event) => {
      if (event.pointerType === 'touch') return;
      card = event.target.closest('.surface-card');
      if (!card) return;
      point = { x: event.clientX, y: event.clientY };
      if (frame) return;

      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!card?.isConnected) return;
        const bounds = card.getBoundingClientRect();
        card.style.setProperty('--mx', (point.x - bounds.left) + 'px');
        card.style.setProperty('--my', (point.y - bounds.top) + 'px');
      });
    };

    document.addEventListener('pointermove', updateSheen, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointermove', updateSheen);
    };
  }, []);
}
