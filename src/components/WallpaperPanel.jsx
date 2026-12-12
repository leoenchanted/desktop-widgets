import React, { useRef, useState } from 'react';
import { FaLink, FaUpload } from 'react-icons/fa';
import { wallpaperApi } from '../api/wallpaperApi';
import { useSettingsStore } from '../store/useSettingsStore';
import DesktopDialog from './ui/DesktopDialog';
import WorkspaceFxControl from './WorkspaceFxControl';

function normalizeWallpaperUrl(value) {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (/^(https?:|data:image\/)/i.test(trimmed)) return trimmed;
  if (/^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) return `https://${trimmed}`;
  return trimmed;
}

function canUseWallpaperValue(value) {
  return /^(https?:|data:image\/)/i.test(value);
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => resolve(event.target.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

const WallpaperPanel = ({ onClose }) => {
  const { bg, ambience, setAmbience, setBg, setWallpaperAsset } = useSettingsStore();
  const [urlInput, setUrlInput] = useState(() => (/^https?:/i.test(bg || '') ? bg : ''));
  const [status, setStatus] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const fileRef = useRef(null);

  const applyWallpaperUrl = () => {
    const nextBg = normalizeWallpaperUrl(urlInput);
    if (!canUseWallpaperValue(nextBg)) {
      setStatus('请输入 http(s) 图片链接，或上传本地图片');
      return;
    }
    setBg(nextBg);
    setUrlInput(nextBg);
    setStatus('壁纸 URL 已保存到本地设置');
  };

  const handleUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setStatus('请选择图片文件');
      event.target.value = '';
      return;
    }

    setIsUploading(true);
    setStatus('正在压缩并保存到浏览器本地...');
    try {
      const result = await wallpaperApi.upload({ file });
      setWallpaperAsset(result.assetId, result.url);
      setUrlInput('');
      setStatus(
        result.compressed
          ? '本地壁纸已高质量压缩并保存'
          : '本地壁纸已原画质保存',
      );
    } catch (error) {
      console.error('Failed to save wallpaper in IndexedDB, falling back to data URL', error);
      const dataUrl = await readAsDataUrl(file);
      setBg(dataUrl);
      setUrlInput('');
      setStatus('已回退为浏览器 data URL 保存');
    } finally {
      setIsUploading(false);
      event.target.value = '';
    }
  };

  return (
    <DesktopDialog title="背景氛围与主题" onClose={onClose}>
      <div className="ambience-options" role="group" aria-label="桌面氛围">
        {[
          ['aurora', '柔和微光', '极淡蓝绿空间光晕'],
          ['grid', '建筑点阵', '28px 的细点阵'],
          ['warm', '暖纸余晖', '低饱和琥珀暖调'],
          ['pure', '纯粹单色', '零干扰的纯色底'],
        ].map(([id, label, description]) => (
          <button key={id} className="quick-card" type="button" aria-pressed={!bg && ambience === id} onClick={() => { setAmbience(id); onClose(); }}>
            <span><strong>{label}</strong><small>{description}</small></span>
          </button>
        ))}
      </div>
      <details className="appearance-advanced">
        <summary>图片壁纸与背景特效</summary>
        <div className="grid gap-4 pt-3">
          <div className="appearance-fx"><span>全局背景特效</span><WorkspaceFxControl /></div>
          <div className="os-wallpaper-presets" aria-label="精选壁纸">
            {[['alpine', '远山 · 清晨'], ['dusk', '山谷 · 日落'], ['night', '深山 · 入夜']].map(([id, label]) => <button key={id} title={`使用${label}壁纸`} aria-pressed={bg === `/wallpapers/${id}.svg`} style={{ backgroundImage: `url(/wallpapers/${id}.svg)` }} onClick={() => { setBg(`/wallpapers/${id}.svg`); setUrlInput(''); setStatus(`已切换至${label}`); }}><span>{label}</span></button>)}
          </div>
          <div
            className="relative h-32 overflow-hidden rounded-2xl border border-white/10 bg-white/8"
            style={bg ? { backgroundImage: `url("${bg.replaceAll('"', '\\"')}")`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
          >
            <div className="absolute inset-0 bg-gradient-to-t from-black/48 via-black/8 to-transparent" />
            <div className="absolute bottom-3 left-3 rounded-full border border-white/12 bg-black/24 px-3 py-1 text-[11px] font-semibold text-white/70 backdrop-blur-md">
              当前壁纸预览
            </div>
          </div>

          <div className="grid gap-2">
            <label className="panel-kicker flex items-center gap-2">
              <FaLink size={10} />
              Image URL
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={urlInput}
                placeholder="https://..."
                onChange={(event) => setUrlInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && urlInput.trim()) {
                    applyWallpaperUrl();
                  }
                }}
                className="min-w-0 flex-1 rounded-xl border border-white/12 bg-white/8 px-3 py-2.5 text-sm text-white/84 outline-none placeholder-white/28 transition-all focus:border-[#80bfff]/40 focus:bg-white/12"
              />
              <button
                onClick={applyWallpaperUrl}
                disabled={!urlInput.trim()}
                className="glass-control flex h-11 items-center justify-center px-4 text-xs font-semibold text-white/66 hover:text-white disabled:opacity-35"
                title="应用 URL 壁纸"
              >
                应用
              </button>
            </div>
            {bg && /^https?:/i.test(bg) && (
              <button
                onClick={() => setUrlInput(bg)}
                className="w-fit text-xs font-semibold text-white/40 transition-colors hover:text-white/72"
              >
                填入当前 URL
              </button>
            )}
          </div>

          <button
            onClick={() => fileRef.current?.click()}
            disabled={isUploading}
            className="glass-control flex items-center gap-3 px-4 py-4 text-left disabled:opacity-40"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#9ae9bd]/14 text-[#c7f7db]">
              <FaUpload size={14} />
            </span>
            <span>
              <span className="block text-sm font-semibold text-white/84">上传本地图片</span>
              <span className="mt-0.5 block text-xs text-white/34">
                过大的图片会做高质量压缩，避免本地存储被快速占满
              </span>
            </span>
          </button>
          <input ref={fileRef} type="file" hidden accept="image/*" onChange={handleUpload} />
        </div>

          {status && <p className="appearance-status" role="status">{status}</p>}
      </details>
    </DesktopDialog>
  );
};

export default WallpaperPanel;
