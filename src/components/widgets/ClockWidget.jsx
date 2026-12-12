import { useEffect, useState } from 'react';
import { formatDate, localDateKey } from '../../utils/date';

const pad = value => String(value).padStart(2, '0');

export default function ClockWidget() {
  const [time, setTime] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <>
      <div className="widget-label"><span>Local time</span><span>Live</span></div>
      <div>
        <time className="w-clock-time" dateTime={time.toISOString()}>
          <span>{pad(time.getHours())}:{pad(time.getMinutes())}</span>
          <span className="w-clock-sec">{pad(time.getSeconds())}</span>
        </time>
        <div className="w-clock-date">{formatDate(localDateKey(time))}</div>
      </div>
    </>
  );
}
