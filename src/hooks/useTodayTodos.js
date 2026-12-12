import { useEffect, useState } from 'react';
import { todoApi } from '../api/todoApi';
import { useTodoStore } from '../store/useTodoStore';
import { useTodayKey } from './useTodayKey';

export function useTodayTodos() {
  const today = useTodayKey();
  const selectedDate = useTodoStore(state => state.currentDate);
  const items = useTodoStore(state => state.items);
  const [snapshot, setSnapshot] = useState([]);

  useEffect(() => {
    if (today === selectedDate) return undefined;
    let active = true;
    todoApi.getByDate(today).then(result => {
      if (active) setSnapshot(result);
    }).catch(() => {});
    return () => { active = false; };
  }, [today, selectedDate, items]);

  return today === selectedDate ? items : snapshot;
}
