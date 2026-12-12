import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'framer-motion';
import { FaCalendarTimes, FaPlus, FaSyncAlt, FaTrash } from 'react-icons/fa';
import { FiCheckSquare } from 'react-icons/fi';
import { useTodoStore } from '../../store/useTodoStore';
import TodoItem from './TodoItem';
import GlassPanel from '../ui/GlassPanel';
import PanelHeader from '../ui/PanelHeader';
import EmptyState from '../ui/EmptyState';

function isRepeatingTodo(todo) {
  return Boolean(todo?.pinGroupId && (todo.repeat === 'daily' || todo.pinned));
}

const RepeatDeleteDialog = ({ todo, onClose, onDeleteSingle, onDeleteFuture }) => {
  if (!todo) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center px-4 py-6"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/55 backdrop-blur-xl" />
      <div
        className="relative w-full max-w-[390px] rounded-[24px] border border-white/14 bg-[#07111d]/95 p-5 text-white shadow-[0_24px_80px_rgba(0,0,0,0.55)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-2xl bg-[#ffb3b3]/12 text-[#ffc7c7]">
            <FaCalendarTimes size={15} />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white/92">删除每日重复日程</h3>
            <p className="mt-1 line-clamp-2 text-xs leading-5 text-white/52">{todo.text}</p>
          </div>
        </div>

        <div className="grid gap-2">
          <button
            type="button"
            onClick={onDeleteSingle}
            className="flex min-h-12 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-3 text-left transition hover:border-white/18 hover:bg-white/[0.09]"
          >
            <FaTrash size={12} className="text-white/52" />
            <span className="min-w-0">
              <strong className="block text-sm text-white/86">删除此日程</strong>
              <small className="block text-xs leading-5 text-white/42">只删除 {todo.date} 这一天，之后仍会继续每日重复。</small>
            </span>
          </button>

          <button
            type="button"
            onClick={onDeleteFuture}
            className="flex min-h-12 items-center gap-3 rounded-2xl border border-[#ffb3b3]/18 bg-[#ffb3b3]/10 px-3 text-left transition hover:border-[#ffb3b3]/30 hover:bg-[#ffb3b3]/14"
          >
            <FaCalendarTimes size={12} className="text-[#ffc7c7]" />
            <span className="min-w-0">
              <strong className="block text-sm text-[#ffe1e1]">删除今天及未来所有日程</strong>
              <small className="block text-xs leading-5 text-[#ffd0d0]/58">删除当前日期和未来同组日程，过去记录保留。</small>
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 h-10 w-full rounded-2xl border border-white/10 bg-white/[0.05] text-sm font-semibold text-white/62 transition hover:bg-white/[0.08] hover:text-white/82"
        >
          取消
        </button>
      </div>
    </div>,
    document.body,
  );
};

const TodoList = ({ todayKey }) => {
  const {
    items,
    currentDate,
    loading,
    setCurrentDate,
    addTodo,
    addRepeatingTodo,
    toggleTodo,
    deleteTodo,
    updateTodo,
    fetchDates,
    fetchTodos,
  } = useTodoStore();

  const [newText, setNewText] = useState('');
  const [filter, setFilter] = useState('all');
  const [clearingDone, setClearingDone] = useState(false);
  const [pendingDeleteTodo, setPendingDeleteTodo] = useState(null);

  useEffect(() => {
    setCurrentDate(todayKey);
  }, [setCurrentDate, todayKey]);

  useEffect(() => {
    fetchTodos(currentDate);
    fetchDates();
  }, [currentDate, fetchDates, fetchTodos]);

  const completedCount = useMemo(
    () => items.filter((item) => Boolean(item.completed)).length,
    [items],
  );
  const visibleItems = items.filter(item => filter === 'all' || Boolean(item.completed) === (filter === 'done'));
  const trimmedNewText = newText.trim();

  const handleAdd = async () => {
    if (!trimmedNewText) return;
    await addTodo(trimmedNewText);
    setNewText('');
    fetchDates();
  };

  const handleAddRepeating = async () => {
    if (!trimmedNewText) return;
    await addRepeatingTodo(trimmedNewText);
    setNewText('');
  };

  const clearCompleted = async () => {
    setClearingDone(true);
    try {
      for (const item of items.filter(todo => todo.completed)) await deleteTodo(item.id, 'single');
    } finally {
      setClearingDone(false);
    }
  };

  const handleDeleteRequest = async (id) => {
    const todo = items.find((item) => item.id === id);
    if (!todo) return;

    if (isRepeatingTodo(todo)) {
      setPendingDeleteTodo(todo);
      return;
    }

    await deleteTodo(id, 'single');
  };

  const handleDeleteSingle = async () => {
    if (!pendingDeleteTodo) return;
    await deleteTodo(pendingDeleteTodo.id, 'single');
    setPendingDeleteTodo(null);
  };

  const handleDeleteFuture = async () => {
    if (!pendingDeleteTodo) return;
    await deleteTodo(pendingDeleteTodo.id, 'future');
    setPendingDeleteTodo(null);
  };

  return (
    <GlassPanel as="article" className="surface-card ws-panel todo-panel" data-slot="tasks" data-module="TodoList" padded={false}>
      <PanelHeader workspace title="任务清单" icon={FiCheckSquare} action={<span className="count-chip">{completedCount}/{items.length}</span>} />
      <form className="todo-input-row" onSubmit={event => { event.preventDefault(); void handleAdd(); }}>
        <input value={newText} onChange={event => setNewText(event.target.value)} placeholder="添加一件要完成的事…" aria-label="添加一个任务" autoComplete="off" />
        <button className="todo-add-btn" type="submit" title="添加任务" aria-label="添加任务" disabled={!trimmedNewText || loading}><FaPlus size={11} /></button>
        <button className="icon-btn todo-repeat-btn" type="button" title="添加每日重复任务" aria-label="添加每日重复任务" disabled={!trimmedNewText || loading} onClick={handleAddRepeating}><FaSyncAlt size={11} /></button>
      </form>
      <div className="todo-filter-bar">
        <div className="todo-filter-tabs" role="group" aria-label="任务筛选">
          {[['all', '全部'], ['active', '进行中'], ['done', '已完成']].map(([key, label]) => (
            <button type="button" key={key} className={filter === key ? 'is-on' : undefined} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>
          ))}
        </div>
        <button className="todo-clear" type="button" disabled={!completedCount || clearingDone || loading} onClick={clearCompleted}>清除已完成</button>
      </div>
      <div className="ws-panel-body todo-scroll scroll-thin">
        {loading ? <p className="panel-empty">加载中…</p> : visibleItems.length ? (
          <div className="todo-list">
            <AnimatePresence initial={false}>
              {visibleItems.map(todo => <TodoItem key={todo.id} todo={todo} onToggle={toggleTodo} onDelete={handleDeleteRequest} onUpdate={updateTodo} />)}
            </AnimatePresence>
          </div>
        ) : <EmptyState title={filter === 'all' ? '今天还没有任务' : '这里没有任务'} icon={FiCheckSquare} />}
      </div>

      <RepeatDeleteDialog
        todo={pendingDeleteTodo}
        onClose={() => setPendingDeleteTodo(null)}
        onDeleteSingle={handleDeleteSingle}
        onDeleteFuture={handleDeleteFuture}
      />
    </GlassPanel>
  );
};

export default TodoList;