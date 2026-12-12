import React, { useEffect, useRef, useState } from 'react';
import { FaLink, FaTrash } from 'react-icons/fa';
import { deleteRecord, getRecord, putRecord } from '../../data/localDb';
import { wallpaperApi } from '../../api/wallpaperApi';

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => resolve(event.target.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

const ImageWidget = ({ widgetId = 'default' }) => {
  const [imgSrc, setImgSrc] = useState(null);
  const [showInput, setShowInput] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);
  const configKey = `image:${widgetId}`;

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const config = await getRecord('widgets', configKey);
      const value = config?.value;
      if (!value || cancelled) return;

      if (value.kind === 'asset' && value.assetId) {
        const objectUrl = await wallpaperApi.getObjectUrl(value.assetId);
        if (!cancelled) setImgSrc(objectUrl);
      } else if (value.kind === 'url' || value.kind === 'dataUrl') {
        setImgSrc(value.url);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [configKey]);

  const saveConfig = async (value) => {
    await putRecord('widgets', {
      key: configKey,
      value,
      updated_at: new Date().toISOString(),
    });
  };

  const handleFile = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    setSaving(true);
    try {
      const result = await wallpaperApi.upload({ file, type: 'image-widget' });
      setImgSrc(result.url);
      await saveConfig({ kind: 'asset', assetId: result.assetId, name: file.name });
    } catch (error) {
      console.error('Failed to save image widget asset', error);
      const dataUrl = await readAsDataUrl(file);
      setImgSrc(dataUrl);
      await saveConfig({ kind: 'dataUrl', url: dataUrl, name: file.name });
    } finally {
      setSaving(false);
      event.target.value = '';
    }
  };

  const handleUrlSubmit = async (event) => {
    if (event.key === 'Enter' && event.target.value.trim()) {
      const url = event.target.value.trim();
      setImgSrc(url);
      setShowInput(false);
      await saveConfig({ kind: 'url', url });
    }
  };

  const handleRemove = async () => {
    setImgSrc(null);
    await deleteRecord('widgets', configKey);
  };

  return (
    <div className="w-photo-wrap">
      <input ref={fileInputRef} type="file" hidden accept="image/*" onChange={handleFile} />
      <img className="w-photo-img" src={imgSrc || '/wallpapers/desktop-frame.svg'} alt="桌面相框" />
      <div className="w-photo-overlay">
        <small>{saving ? '正在保存…' : '把喜欢的风景留在身边'}</small>
        <div className="photo-actions">
          {showInput ? (
            <input className="photo-url" autoFocus placeholder="粘贴图片链接" aria-label="图片链接" onKeyDown={handleUrlSubmit} onBlur={() => setShowInput(false)} />
          ) : (
            <>
              <button className="w-photo-upload-btn photo-extra" type="button" onClick={() => setShowInput(true)} title="图片链接" aria-label="图片链接"><FaLink size={10} /></button>
              {imgSrc && <button className="w-photo-upload-btn photo-extra" type="button" onClick={handleRemove} title="移除图片" aria-label="移除图片"><FaTrash size={10} /></button>}
              <button className="w-photo-upload-btn" type="button" disabled={saving} onClick={() => fileInputRef.current?.click()}>更换图片</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ImageWidget;
