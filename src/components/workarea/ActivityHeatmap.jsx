import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FaChartArea, FaExternalLinkAlt } from 'react-icons/fa';
import { activityApi, countActivityWords } from '../../api/activityApi';
import { useDebounce } from '../../hooks/useDebounce';
import { useMarkdownStore } from '../../store/useMarkdownStore';
import { usePomodoroStore } from '../../store/usePomodoroStore';
import { useTodoStore } from '../../store/useTodoStore';
import { formatShort } from '../../utils/date';
import GlassPanel from '../ui/GlassPanel';
import PanelHeader from '../ui/PanelHeader';

const RECENT_DAYS = 16 * 7;

function chunkWeeks(days) {
  const weeks = [];
  for (let index = 0; index < days.length; index += 7) {
    weeks.push(days.slice(index, index + 7));
  }
  return weeks;
}

function getActivityScore(day) {
  const markdownScore = Math.min(40, day.markdownWords / 20);
  const todoScore = Math.min(30, day.completedTodos * 8);
  const focusScore = Math.min(25, day.focusMinutes / 2);
  const reviewScore = day.hasReview ? 5 : 0;
  return Math.round(markdownScore + todoScore + focusScore + reviewScore);
}

function getActivityLevel(score) {
  if (score <= 0) return 0;
  if (score < 20) return 1;
  if (score < 45) return 2;
  if (score < 75) return 3;
  return 4;
}

function getStreak(days) {
  let streak = 0;
  const realDays = days.filter((day) => !day.isFuture).slice().reverse();
  for (const day of realDays) {
    if (day.score <= 0) break;
    streak += 1;
  }
  return streak;
}

function recalculateDay(day) {
  const score = getActivityScore(day);
  return {
    ...day,
    score,
    level: getActivityLevel(score),
  };
}

const BreakdownRow = ({ label, value, max, tone = 'green' }) => {
  const numericValue = Number(value) || 0;
  const width = Math.max(0, Math.min(100, Math.round((numericValue / max) * 100)));

  return (
    <div className="activity-breakdown-row">
      <div className="activity-breakdown-label">
        <span>{label}</span>
        <strong>{numericValue}</strong>
      </div>
      <div className="activity-breakdown-track">
        <span className={`activity-breakdown-fill tone-${tone}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
};

const ActivityHeatmap = ({ todayKey, selectedDate, onDateSelect, visible = true }) => {
  const scrollRef = useRef(null);
  const [storedDays, setStoredDays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [previewDate, setPreviewDate] = useState(null);
  const markdownCurrentDate = useMarkdownStore((state) => state.currentDate);
  const markdownPages = useMarkdownStore((state) => state.pages);
  const markdownContent = useMarkdownStore((state) => state.content);
  const todoCurrentDate = useTodoStore((state) => state.currentDate);
  const todoItems = useTodoStore((state) => state.items);
  const pomodoroCurrentDate = usePomodoroStore((state) => state.currentDate);
  const pomodoroSessionCount = usePomodoroStore((state) => state.sessionCount);
  const pomodoroFocusMinutes = usePomodoroStore((state) => state.focusMinutes);

  const liveMarkdownStats = useMemo(() => {
    const content = markdownPages.length
      ? markdownPages.map((page) => page.content || '').join('\n')
      : markdownContent;

    return {
      chars: content.length,
      words: countActivityWords(content),
    };
  }, [markdownContent, markdownPages]);

  const markdownDigest = `${markdownCurrentDate}:${liveMarkdownStats.chars}:${liveMarkdownStats.words}`;
  const todoDigest = `${todoCurrentDate}:${todoItems.length}:${todoItems.filter((item) => Boolean(item.completed)).length}`;
  const pomodoroDigest = `${pomodoroCurrentDate}:${pomodoroSessionCount}:${pomodoroFocusMinutes}`;
  const refreshKey = useDebounce(`${todayKey}:${markdownDigest}:${todoDigest}:${pomodoroDigest}`, 800);

  useEffect(() => {
    let cancelled = false;
    window.queueMicrotask(() => {
      if (!cancelled) setLoading(true);
    });

    activityApi.getHeatmapWindow(RECENT_DAYS, todayKey)
      .then((nextDays) => {
        if (cancelled) return;
        setStoredDays(nextDays);
      })
      .catch((error) => {
        console.error('Failed to load activity heatmap', error);
        if (!cancelled) setStoredDays([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshKey, todayKey]);

  const days = useMemo(() => storedDays.map((day) => {
    if (day.isFuture) return day;
    let nextDay = day;

    if (day.date === markdownCurrentDate) {
      nextDay = {
        ...nextDay,
        markdownChars: liveMarkdownStats.chars,
        markdownWords: liveMarkdownStats.words,
      };
    }

    if (day.date === todoCurrentDate) {
      nextDay = {
        ...nextDay,
        completedTodos: todoItems.filter((item) => Boolean(item.completed)).length,
        totalTodos: todoItems.length,
      };
    }

    if (day.date === pomodoroCurrentDate) {
      nextDay = {
        ...nextDay,
        focusMinutes: pomodoroFocusMinutes,
        pomodoroCount: pomodoroSessionCount,
      };
    }

    return recalculateDay(nextDay);
  }), [
    liveMarkdownStats.chars,
    liveMarkdownStats.words,
    markdownCurrentDate,
    pomodoroCurrentDate,
    pomodoroFocusMinutes,
    pomodoroSessionCount,
    storedDays,
    todoCurrentDate,
    todoItems,
  ]);

  const weeks = useMemo(() => chunkWeeks(days).slice(-16), [days]);
  const activeDate = previewDate || selectedDate || todayKey;
  const activeDay = useMemo(
    () => days.find((day) => day.date === activeDate) || days.find((day) => day.date === todayKey) || null,
    [activeDate, days, todayKey],
  );
  const realDays = useMemo(() => days.filter((day) => !day.isFuture), [days]);
  const totals = useMemo(() => ({
    activeDays: realDays.filter((day) => day.score > 0).length,
    streak: getStreak(days),
  }), [days, realDays]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!visible || !scroller || loading || !weeks.length) return;
    const frame = requestAnimationFrame(() => {
      scroller.scrollLeft = scroller.scrollWidth;
    });
    return () => cancelAnimationFrame(frame);
  }, [loading, weeks.length, visible]);

  const handleDayClick = (day) => {
    if (day.isFuture) return;
    setPreviewDate(day.date);
  };

  const handleJumpToDate = () => {
    if (!activeDay?.date || activeDay.isFuture) return;
    onDateSelect?.(activeDay.date);
  };

  return (
    <GlassPanel as="article" className="surface-card ws-panel heat-panel" data-module="ActivityHeatmap" data-slot="activity" padded={false}>
      <PanelHeader workspace title="活动热力图" icon={FaChartArea} action={<span className="count-chip">近 16 周</span>} />
      <div className="ws-panel-body scroll-thin" aria-busy={loading}>
        <div className="heat-summary">
          <div className="heat-stat"><strong>{totals.activeDays}</strong><small>活跃天数</small></div>
          <div className="heat-stat"><strong>{totals.streak} 天</strong><small>当前连续</small></div>
        </div>
        <div className="heat-grid-wrap scroll-thin" ref={scrollRef}>
          <div className="heat-grid">
            {weeks.flat().map(day => (
              <button type="button" key={day.date} className={'heat-cell' + (day.date === activeDate ? ' is-selected' : '')}
                data-lv={day.level} disabled={day.isFuture} title={day.date + '，' + day.score + ' 分'}
                aria-label={day.date + ' 活动等级 ' + day.level} aria-pressed={day.date === activeDate}
                onClick={() => handleDayClick(day)} />
            ))}
          </div>
        </div>
        <div className="heat-detail">
          <span>{previewDate && activeDay ? formatShort(activeDay.date) + ' · ' + activeDay.score + ' 分' : '点击色块查看当日记录'}</span>
          <span className="heat-legend">少 {[0, 2, 4].map(level => <i key={level} className="heat-cell" data-lv={level} />)} 多</span>
        </div>
        {previewDate && activeDay && (
          <div className="heat-breakdown">
            <div className="activity-breakdown">
              <BreakdownRow label="记录字数" value={activeDay.markdownWords} max={1200} />
              <BreakdownRow label="完成任务" value={activeDay.completedTodos} max={5} />
              <BreakdownRow label="专注分钟" value={activeDay.focusMinutes} max={90} />
              <BreakdownRow label="每日回顾" value={activeDay.hasReview ? 1 : 0} max={1} />
            </div>
            <button className="ghost-btn is-outline" type="button" onClick={handleJumpToDate} disabled={activeDay.date === selectedDate}>
              <FaExternalLinkAlt size={10} />{activeDay.date === selectedDate ? '当前已在这一天' : '跳到这一天的数据'}
            </button>
          </div>
        )}
      </div>
    </GlassPanel>
  );
};

export default ActivityHeatmap;
