import { useTodayTodos } from '../../hooks/useTodayTodos';

export default function TodoSnapshotWidget() {
  const pending = useTodayTodos().filter(todo => !todo.completed);
  return (
    <>
      <div className="widget-label"><span>Today tasks</span><span>{pending.length} left</span></div>
      <div className="w-mini-list">
        {pending.length ? pending.slice(0, 4).map(todo => (
          <div className="w-mini-row" key={todo.id}><span className="w-mini-dot" /><span className="truncate">{todo.text}</span></div>
        )) : <p className="w-horo-tip">今日待办已全部完成</p>}
      </div>
    </>
  );
}
