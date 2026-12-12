import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FiVolume2, FiVolumeX } from 'react-icons/fi';
import { AMBIENT_SOUNDS, getAmbientSound } from '../data/ambientSounds';
import { getSetting, setSetting } from '../data/localDb';

const DEFAULT_VOLUME = 0.36;

function createNoiseBuffer(context, type) {
  const length = context.sampleRate * 2;
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);

  if (type === 'pink') {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let index = 0; index < length; index += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[index] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  if (type === 'rain') {
    let base = 0;
    let drop = 0;
    for (let index = 0; index < length; index += 1) {
      const white = Math.random() * 2 - 1;
      base = (base + 0.06 * white) / 1.06;
      drop = Math.random() > 0.996 ? 0.22 : drop * 0.92;
      data[index] = base * 1.4 + white * drop;
    }
    return buffer;
  }

  if (type === 'brown') {
    let last = 0;
    for (let index = 0; index < length; index += 1) {
      const white = Math.random() * 2 - 1;
      data[index] = (last + 0.02 * white) / 1.02;
      last = data[index];
      data[index] *= 3.5;
    }
    return buffer;
  }

  for (let index = 0; index < length; index += 1) {
    data[index] = (Math.random() * 2 - 1) * 0.5;
  }
  return buffer;
}

async function sampleExists(src) {
  try {
    const response = await fetch(src, { method: 'HEAD', cache: 'no-store' });
    return response.ok;
  } catch {
    return false;
  }
}

const AmbientPlayer = () => {
  const [selectedId, setSelectedId] = useState('white');
  const [volume, setVolume] = useState(DEFAULT_VOLUME);
  const [muted, setMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [message, setMessage] = useState('');
  const [settingsReady, setSettingsReady] = useState(false);
  const contextRef = useRef(null);
  const gainRef = useRef(null);
  const sourceRef = useRef(null);
  const audioRef = useRef(null);
  const panelRef = useRef(null);

  const selectedSound = getAmbientSound(selectedId);
  const outputVolume = muted ? 0 : volume;

  const stopAll = useCallback(() => {
    if (sourceRef.current) {
      try {
        sourceRef.current.stop();
      } catch {
        // Source may already be stopped by the browser.
      }
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, []);

  const ensureAudioContext = useCallback(() => {
    if (!contextRef.current) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error('当前浏览器不支持 WebAudio');
      contextRef.current = new AudioContextClass();
      gainRef.current = contextRef.current.createGain();
      gainRef.current.connect(contextRef.current.destination);
    }
    return contextRef.current;
  }, []);

  const startGenerated = useCallback(async (sound) => {
    stopAll();
    const context = ensureAudioContext();
    if (context.state === 'suspended') await context.resume();

    const source = context.createBufferSource();
    source.buffer = createNoiseBuffer(context, sound.id);
    source.loop = true;
    source.connect(gainRef.current);
    gainRef.current.gain.setTargetAtTime(outputVolume, context.currentTime, 0.06);
    source.start();
    sourceRef.current = source;
  }, [ensureAudioContext, outputVolume, stopAll]);

  const startSample = useCallback(async (sound) => {
    const exists = await sampleExists(sound.src);
    if (!exists) {
      throw new Error(`把 ${sound.fileName} 放到 public/audio/ambient 后再播放`);
    }

    stopAll();
    if (!audioRef.current) audioRef.current = new Audio();
    audioRef.current.src = sound.src;
    audioRef.current.loop = true;
    audioRef.current.volume = outputVolume;
    await audioRef.current.play();
  }, [outputVolume, stopAll]);

  const startPlayback = useCallback(async (soundId = selectedId) => {
    const sound = getAmbientSound(soundId);
    setMessage('');

    try {
      if (sound.type === 'generated') {
        await startGenerated(sound);
      } else {
        await startSample(sound);
      }
      setIsPlaying(true);
    } catch (error) {
      stopAll();
      setIsPlaying(false);
      setMessage(error.message || '播放失败，请检查音源文件');
    }
  }, [selectedId, startGenerated, startSample, stopAll]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const [storedSound, storedVolume, storedMuted] = await Promise.all([
        getSetting('ambientSound', 'white'),
        getSetting('ambientVolume', DEFAULT_VOLUME),
        getSetting('ambientMuted', false),
      ]);

      if (cancelled) return;
      setSelectedId(getAmbientSound(storedSound).id);
      setVolume(Number(storedVolume ?? DEFAULT_VOLUME));
      setMuted(Boolean(storedMuted));
      setSettingsReady(true);
    })();

    return () => {
      cancelled = true;
      stopAll();
    };
  }, [stopAll]);

  useEffect(() => {
    if (!settingsReady) return;
    setSetting('ambientSound', selectedId);
  }, [selectedId, settingsReady]);

  useEffect(() => {
    if (!settingsReady) return;
    setSetting('ambientVolume', volume);
  }, [settingsReady, volume]);

  useEffect(() => {
    if (!settingsReady) return;
    setSetting('ambientMuted', muted);
  }, [muted, settingsReady]);

  useEffect(() => {
    if (gainRef.current && contextRef.current) {
      gainRef.current.gain.setTargetAtTime(outputVolume, contextRef.current.currentTime, 0.05);
    }
    if (audioRef.current) audioRef.current.volume = outputVolume;
  }, [outputVolume]);

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        setExpanded(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  const stop = () => {
    stopAll();
    setIsPlaying(false);
  };

  const selectSound = (soundId) => {
    setSelectedId(soundId);
    void startPlayback(soundId);
  };

  return (
    <div className="ambient-control" ref={panelRef} data-module="AmbientPlayer" onKeyDown={event => {
      if (event.key === 'Escape' && expanded) {
        event.stopPropagation();
        setExpanded(false);
        panelRef.current?.querySelector('button')?.focus();
      }
    }}>
      <button className={'ambient-pill' + (isPlaying ? ' is-playing' : '')} type="button" onClick={() => setExpanded(value => !value)} aria-expanded={expanded} aria-label="环境音控制" title="环境音控制">
        <span className="eq-bars" aria-hidden="true"><span /><span /><span /></span>
        <span>{isPlaying ? selectedSound.label : '环境音'}</span>
      </button>
      {expanded && (
        <div className="popover-panel ambient-popover" aria-label="环境音">
          <div className="ambient-popover-head">
            <strong>环境白噪音</strong>
            <button className="ghost-btn" type="button" onClick={stop} disabled={!isPlaying}>停止</button>
          </div>
          <div className="ambient-options">
            {AMBIENT_SOUNDS.filter(sound => sound.type === 'generated').map(sound => (
              <button key={sound.id} className={'ghost-btn is-outline' + (isPlaying && selectedId === sound.id ? ' is-primary' : '')} type="button" onClick={() => selectSound(sound.id)} aria-pressed={isPlaying && selectedId === sound.id}>{sound.label}</button>
            ))}
          </div>
          <div className="ambient-popover-volume">
            <button className="icon-btn" type="button" onClick={() => setMuted(value => !value)} title={muted ? '取消静音' : '静音'} aria-label={muted ? '取消静音' : '静音'}>{muted ? <FiVolumeX size={14} /> : <FiVolume2 size={14} />}</button>
            <label htmlFor="ambient-volume">音量</label>
            <input id="ambient-volume" type="range" min="0" max="1" step="0.02" value={volume} onChange={event => setVolume(Number(event.target.value))} />
          </div>
          <details className="ambient-extra">
            <summary>更多环境音</summary>
            <div className="ambient-options">
              {AMBIENT_SOUNDS.filter(sound => sound.type === 'sample').map(sound => (
                <button key={sound.id} className={'ghost-btn is-outline' + (isPlaying && selectedId === sound.id ? ' is-primary' : '')} type="button" onClick={() => selectSound(sound.id)}>{sound.label}</button>
              ))}
            </div>
          </details>
          {message && <p className="ambient-error" role="status">{message}</p>}
        </div>
      )}
    </div>
  );
};

export default AmbientPlayer;
