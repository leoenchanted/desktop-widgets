import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { FiChevronUp } from 'react-icons/fi';
import { useClock } from '../hooks/useClock';

export default function LockScreen({ onEnter }) {
  const now = useClock();
  const reduce = useReducedMotion();
  const buttonRef = useRef(null);
  const wheelRef = useRef({ sum: 0, at: 0 });

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    buttonRef.current?.focus({ preventScroll: true });
    return () => { document.body.style.overflow = overflow; };
  }, []);

  const date = now.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
  const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });

  return (
    <motion.section
      className="lock-screen"
      data-module="LockScreen"
      aria-label="锁屏界面"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: reduce ? 0 : '-100%' }}
      transition={{ duration: reduce ? 0 : 0.62, ease: [0.22, 1, 0.36, 1] }}
      drag="y"
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0.78, bottom: 0.06 }}
      dragMomentum={false}
      onDragEnd={(_, info) => {
        if (info.offset.y < -75 || (info.offset.y < -20 && info.velocity.y < -500)) onEnter();
      }}
      onKeyDown={event => {
        if (event.key === 'Tab') {
          event.preventDefault();
          buttonRef.current?.focus();
        }
      }}
      onWheel={event => {
        const stamp = Date.now();
        if (stamp - wheelRef.current.at > 250) wheelRef.current.sum = 0;
        wheelRef.current.at = stamp;
        wheelRef.current.sum += Math.max(0, event.deltaY);
        if (wheelRef.current.sum > 100) onEnter();
      }}
    >
      <div className="lock-top"><span>d. desktop</span><span>Local First · Private Space</span></div>
      <div className="lock-center">
        <div className="lock-date">{date}</div>
        <time className="lock-time" dateTime={time}>{time}</time>
        <p className="lock-quote">把时间，留给喜欢的事。</p>
      </div>
      <button ref={buttonRef} type="button" className="lock-btn" onClick={onEnter} title="向上滑动、滚动、点击或按 Enter 解锁">
        <FiChevronUp className="lock-chevron" size={18} aria-hidden="true" />
        <span>点击或按 Enter 进入桌面</span>
      </button>
      <div className="lock-bottom"><span>慢一点，也很好</span><span>PRIVATE SPACE</span></div>
    </motion.section>
  );
}
