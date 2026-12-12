import { useClock } from '../../hooks/useClock';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

export default function CalendarWidget() {
  const now = useClock();
  const year = now.getFullYear();
  const month = now.getMonth();
  const start = new Date(year, month, 1).getDay();
  const monthLength = new Date(year, month + 1, 0).getDate();
  const cellCount = Math.ceil((start + monthLength) / 7) * 7;

  return (
    <>
      <div className="w-cal-head"><span className="w-cal-title">{year}年 {month + 1}月</span><span className="widget-label">Calendar</span></div>
      <div className="w-cal-grid">
        {WEEKDAYS.map(day => <span className="w-cal-wk" key={day}>{day}</span>)}
        {Array.from({ length: cellCount }, (_, index) => {
          const date = new Date(year, month, index - start + 1);
          const currentMonth = date.getMonth() === month;
          const today = currentMonth && date.getDate() === now.getDate();
          return <span key={index} className={'w-cal-day' + (today ? ' is-today' : '') + (!currentMonth ? ' is-dim' : '')} aria-current={today ? 'date' : undefined}>{date.getDate()}</span>;
        })}
      </div>
    </>
  );
}
