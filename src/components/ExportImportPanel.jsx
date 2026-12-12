import React, { useRef, useState } from 'react';
import { exportBackup, importBackup } from '../utils/backup';
import DesktopDialog from './ui/DesktopDialog';
import AutoBackupSettings from './AutoBackupSettings';

const ExportImportPanel = ({ onClose, onBeforeExport, onBeforeImport }) => {
  const [status, setStatus] = useState(null);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef(null);

  const handleExport = async () => {
    setStatus('exporting');
    try {
      await onBeforeExport();
      await exportBackup();
      setStatus('exported');
      setTimeout(() => setStatus(null), 2200);
    } catch (error) {
      console.error('Failed to export backup', error);
      setStatus('error');
    }
  };

  const handleImport = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setImporting(true);
    setStatus('importing');
    try {
      await onBeforeImport();
      const result = await importBackup(file);
      setStatus(
        `导入成功：${result.counts.todos} 个任务，${result.counts.markdown} 篇草稿，${result.counts.canvases} 张画布，${result.counts.assets} 个本地资源`,
      );
      setTimeout(() => window.location.reload(), 1200);
    } catch (error) {
      setStatus(`导入失败：${error.message}`);
    } finally {
      setImporting(false);
      event.target.value = '';
    }
  };

  return (
    <DesktopDialog title="数据备份与恢复" onClose={onClose}>
      <div className="backup-content">
        <p>日记、待办、组件布局和画布都保存在本机。你可以随时导出完整 JSON，或导入旧备份恢复数据。</p>
        <div className="backup-actions">
          <button className="ghost-btn is-primary" type="button" onClick={handleExport} disabled={status === 'exporting' || importing}>导出完整 JSON</button>
          <button className="ghost-btn is-outline" type="button" onClick={() => fileRef.current?.click()} disabled={importing}>导入 JSON 恢复</button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={handleImport} />
        </div>
        {status && <p role="status" className={status === 'error' || status.startsWith('导入失败') ? 'backup-error' : undefined}>
          {status === 'exporting' ? '正在导出…' : status === 'importing' ? '正在导入…' : status === 'error' ? '操作失败，请重试' : status === 'exported' ? '导出成功' : status}
        </p>}
        <details className="backup-advanced">
          <summary>自动备份与本地快照</summary>
          <AutoBackupSettings />
        </details>
      </div>
    </DesktopDialog>
  );
};

export default ExportImportPanel;
