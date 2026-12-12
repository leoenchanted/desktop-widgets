import React, { useEffect, useRef, useState } from 'react';
import { FaBell, FaCheck, FaCog, FaRedo, FaSeedling, FaVolumeUp } from 'react-icons/fa';
import { usePomodoroStore } from '../../store/usePomodoroStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import GlassPanel from '../ui/GlassPanel';
import IconButton from '../ui/IconButton';
import PanelHeader from '../ui/PanelHeader';

const RADIUS = 56;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const DURATION_PRESETS = [15, 25, 45, 60];

const getNotificationPermission = () => {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return window.Notification.permission;
};

const playCompletionSound = () => {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;

  const context = new AudioContext();
  const now = context.currentTime;
  const output = context.createGain();
  output.gain.setValueAtTime(0.0001, now);
  output.gain.exponentialRampToValueAtTime(0.12, now + 0.025);
  output.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
  output.connect(context.destination);

  [0, 0.16].forEach((offset, index) => {
    const oscillator = context.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(index === 0 ? 660 : 880, now + offset);
    oscillator.connect(output);
    oscillator.start(now + offset);
    oscillator.stop(now + offset + 0.18);
  });

  window.setTimeout(() => {
    context.close().catch(() => {});
  }, 760);
};

const PomodoroTimer = ({ todayKey }) => {
  const {
    minutes,
    seconds,
    durationMinutes,
    isRunning,
    completionSignal,
    soundEnabled,
    notificationEnabled,
    sessionCount,
    focusMinutes,
    initializeDuration,
    setSoundEnabled,
    setNotificationEnabled,
    setDuration,
    start,
    pause,
    reset,
    cleanup,
    setCurrentDate,
    syncWithClock,
  } = usePomodoroStore();
  const username = useSettingsStore((state) => state.username);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState(getNotificationPermission);
  const [notificationStatus, setNotificationStatus] = useState('');
  const lastCompletionSignalRef = useRef(completionSignal);
  const settingsPanelRef = useRef(null);
  const settingsButtonRef = useRef(null);

  useEffect(() => {
    initializeDuration();
    return () => cleanup();
  }, [cleanup, initializeDuration]);

  useEffect(() => {
    setCurrentDate(todayKey);
  }, [setCurrentDate, todayKey]);

  useEffect(() => {
    const handleResume = () => {
      syncWithClock();
    };

    window.addEventListener('focus', handleResume);
    document.addEventListener('visibilitychange', handleResume);

    return () => {
      window.removeEventListener('focus', handleResume);
      document.removeEventListener('visibilitychange', handleResume);
    };
  }, [syncWithClock]);

  useEffect(() => {
    if (notificationEnabled && ['denied', 'unsupported'].includes(notificationPermission)) {
      setNotificationEnabled(false);
    }
  }, [notificationEnabled, notificationPermission, setNotificationEnabled]);

  useEffect(() => {
    if (!settingsOpen) return undefined;

    const handlePointerDown = (event) => {
      const panel = settingsPanelRef.current;
      const button = settingsButtonRef.current;
      if (panel?.contains(event.target) || button?.contains(event.target)) return;
      setSettingsOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [settingsOpen]);

  useEffect(() => {
    if (completionSignal === 0 || completionSignal === lastCompletionSignalRef.current) return;
    lastCompletionSignalRef.current = completionSignal;

    if (soundEnabled) playCompletionSound();

    if (
      notificationEnabled
      && typeof window !== 'undefined'
      && 'Notification' in window
      && window.Notification.permission === 'granted'
    ) {
      new window.Notification(`${username || 'Guest'}，您的番茄钟到点啦！`, {
        icon: '/pwa-icon.svg',
        tag: 'desktop-widgets-pomodoro',
        renotify: true,
      });
    }
  }, [completionSignal, notificationEnabled, soundEnabled, username]);

  const handleToggleNotification = async () => {
    if (notificationEnabled) {
      await setNotificationEnabled(false);
      setNotificationStatus('桌面通知已关闭');
      return;
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      setNotificationStatus('当前浏览器不支持桌面通知');
      return;
    }

    const permission = window.Notification.permission === 'default'
      ? await window.Notification.requestPermission()
      : window.Notification.permission;

    setNotificationPermission(permission);

    if (permission === 'granted') {
      await setNotificationEnabled(true);
      setNotificationStatus('桌面通知已开启');
      return;
    }

    await setNotificationEnabled(false);
    setNotificationStatus(permission === 'denied' ? '浏览器已拒绝通知权限' : '需要允许通知后才能开启');
  };

  const formatTime = (m, s) => `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  const remainingSeconds = minutes * 60 + seconds;
  const totalSeconds = durationMinutes * 60;
  const progress = totalSeconds > 0 ? remainingSeconds / totalSeconds : 0;

  return (
    <GlassPanel as="article" className="surface-card ws-panel focus-panel" data-module="PomodoroTimer" data-slot="focus" padded={false}>
      <PanelHeader workspace title="专注番茄钟" icon={FaSeedling} action={
        <div className="panel-actions">
          <IconButton ref={settingsButtonRef} icon={FaCog} onClick={() => setSettingsOpen(value => !value)} active={settingsOpen} title="番茄钟设置" />
          <span className="count-chip" title={focusMinutes + ' 分钟专注'}>今日 {sessionCount} 轮</span>
        </div>
      } />

      {settingsOpen && (
        <div ref={settingsPanelRef} className="pomodoro-settings-popover absolute right-4 top-14 z-30 w-[min(16rem,calc(100%-2rem))] p-3">
          <div className="mb-2 flex items-center justify-between gap-3 px-1">
            <span className="text-xs font-semibold text-white/86">提醒设置</span>
            <span className="text-[10px] font-medium text-white/52">完成时触发</span>
          </div>
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className="pomodoro-settings-option flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left"
            >
              <span className="flex min-w-0 items-center gap-2">
                <FaVolumeUp size={13} className="text-white/70" />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-white/90">结束提示音</span>
                  <span className="block text-[10px] text-white/62">默认开启，完成时播放短提示</span>
                </span>
              </span>
              <span className={`flex h-5 w-9 flex-shrink-0 items-center rounded-full p-0.5 transition-colors ${
                soundEnabled ? 'justify-end bg-[#7ee7ad]/32' : 'justify-start bg-white/12'
              }`}>
                <span className="h-4 w-4 rounded-full bg-white/86 shadow-sm" />
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleNotification}
              className="pomodoro-settings-option flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left"
            >
              <span className="flex min-w-0 items-center gap-2">
                <FaBell size={13} className="text-white/70" />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-white/90">桌面通知</span>
                  <span className="block text-[10px] text-white/62">
                    {notificationPermission === 'unsupported'
                      ? '当前浏览器不支持'
                      : notificationPermission === 'denied'
                        ? '需要在浏览器设置中允许'
                        : notificationEnabled
                          ? '已开启系统通知'
                          : '结束时显示系统通知'}
                  </span>
                </span>
              </span>
              <span className={`flex h-5 w-9 flex-shrink-0 items-center rounded-full p-0.5 transition-colors ${
                notificationEnabled ? 'justify-end bg-[#80bfff]/34' : 'justify-start bg-white/12'
              }`}>
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-white/86 text-[8px] text-[#1b2733] shadow-sm">
                  {notificationEnabled && <FaCheck size={8} />}
                </span>
              </span>
            </button>
          </div>

          <label className="pomo-custom-duration">
            自定义分钟数
            <input type="number" min="1" max="120" value={durationMinutes} onChange={event => { if (event.target.value) setDuration(event.target.value); }} disabled={isRunning} title="自定义番茄钟分钟数" />
          </label>
          {notificationStatus && (
            <div className="mt-2 rounded-lg border border-[#80bfff]/18 bg-[#80bfff]/10 px-2.5 py-2 text-[10px] leading-relaxed text-white/72">
              {notificationStatus}
            </div>
          )}
        </div>
      )}

      <div className="ws-panel-body">
        <div className="pomo-wrap">
          <div className={'pomo-ring-box' + (isRunning ? ' is-running' : '')}>
            <svg className="pomo-svg" viewBox="0 0 128 128" aria-hidden="true">
              <circle className="pomo-track" cx="64" cy="64" r={RADIUS} />
              <circle className="pomo-progress" cx="64" cy="64" r={RADIUS} strokeDasharray={CIRCUMFERENCE} strokeDashoffset={CIRCUMFERENCE * (1 - progress)} />
            </svg>
            <div className="pomo-center">
              <div className="pomo-digits">{formatTime(minutes, seconds)}</div>
              <div className="pomo-sub">{isRunning ? '专注中' : '准备开始'}</div>
            </div>
          </div>
          <div className="pomo-presets" role="group" aria-label="专注时长">
            {DURATION_PRESETS.map(duration => (
              <button key={duration} type="button" className={durationMinutes === duration ? 'is-on' : undefined} aria-pressed={durationMinutes === duration} onClick={() => setDuration(duration)} disabled={isRunning}>{duration}m</button>
            ))}
          </div>
          <div className="pomo-actions">
            <button className="pomo-main-btn" type="button" title={isRunning ? '暂停' : '开始'} onClick={isRunning ? pause : start}>{isRunning ? '暂停专注' : '开始专注'}</button>
            <button className="icon-btn" type="button" onClick={reset} aria-label="重置" title="重置"><FaRedo size={13} /></button>
          </div>
        </div>
      </div>
    </GlassPanel>
  );
};

export default PomodoroTimer;
