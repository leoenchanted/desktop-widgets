import { useState } from 'react';
import { motion } from 'framer-motion';
import { FiCheck, FiTrash2 } from 'react-icons/fi';

export default function TodoItem({ todo, onToggle, onDelete, onUpdate }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(todo.text);
  const completed = Boolean(todo.completed);
  const repeating = Boolean(todo.pinGroupId && (todo.repeat === 'daily' || todo.pinned));

  const save = () => {
    const value = text.trim();
    if (value && value !== todo.text) onUpdate(todo.id, value);
    setEditing(false);
  };

  return (
    <motion.div layout="position" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={'todo-row' + (completed ? ' is-done' : '')}>
      <button className="todo-check" type="button" onClick={() => onToggle(todo.id)} title={completed ? '标记未完成' : '标记完成'} aria-label={completed ? '标记未完成' : '标记完成'} aria-pressed={completed}>
        {completed && <FiCheck size={11} />}
      </button>
      {editing ? (
        <input autoFocus className="todo-inline-edit" value={text} aria-label="编辑任务" onChange={event => setText(event.target.value)} onBlur={save} onKeyDown={event => {
          if (event.key === 'Enter') save();
          if (event.key === 'Escape') {
            event.stopPropagation();
            setEditing(false);
          }
        }} />
      ) : (
        <button className="todo-text" type="button" onClick={() => { setText(todo.text); setEditing(true); }}>{todo.text}</button>
      )}
      {repeating && <span className="todo-tag" title="每日重复日程">每日</span>}
      <button className="todo-del" type="button" onClick={() => onDelete(todo.id)} title="删除任务" aria-label="删除任务"><FiTrash2 size={12} /></button>
    </motion.div>
  );
}
