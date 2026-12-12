import { FiCalendar } from 'react-icons/fi';
import TodoList from './TodoList';
import MarkdownEditor from './MarkdownEditor';
import PomodoroTimer from './PomodoroTimer';
import PinnedNote from './PinnedNote';
import ActivityHeatmap from './ActivityHeatmap';
import { useTodayKey } from '../../hooks/useTodayKey';
import { useMarkdownStore } from '../../store/useMarkdownStore';

const views = [
  ['all', '全景'], ['write', '日记'], ['tasks', '任务'],
  ['focus', '专注'], ['notes', '置顶'], ['activity', '热力图'],
];

export default function WorkArea({ view = 'all', onViewChange, visible }) {
  const todayKey = useTodayKey();
  const selectedDate = useMarkdownStore(state => state.currentDate);
  const setDate = useMarkdownStore(state => state.setCurrentDate);
  const loading = useMarkdownStore(state => state.loading);

  return (
    <div className="workspace-shell" data-module="WorkArea" data-view={view}>
      <div className="workspace-head">
        <div className="ws-title-group">
          <h1>工作空间</h1>
          <label className="ws-date-pill">
            <FiCalendar size={13} aria-hidden="true" />
            <input type="date" aria-label="工作区日期" value={selectedDate} disabled={loading} onChange={event => {
              if (event.target.value) void setDate(event.target.value);
            }} />
          </label>
        </div>
        <div className="ws-view-tabs" role="group" aria-label="工作区视图">
          {views.map(([id, label]) => (
            <button type="button" key={id} onClick={() => onViewChange(id)} aria-pressed={view === id}>{label}</button>
          ))}
        </div>
      </div>
      <div className="ws-grid">
        <div className="ws-col">
          <TodoList todayKey={selectedDate} />
          <PinnedNote />
        </div>
        <MarkdownEditor todayKey={todayKey} />
        <div className="ws-col">
          <PomodoroTimer todayKey={selectedDate} />
          <ActivityHeatmap
            visible={visible && (view === 'all' || view === 'activity')}
            todayKey={todayKey}
            selectedDate={selectedDate}
            onDateSelect={date => { void setDate(date); onViewChange('all'); }}
          />
        </div>
      </div>
    </div>
  );
}
