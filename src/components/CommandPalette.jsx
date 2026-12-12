import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FaCalendarAlt,
  FaDownload,
  FaExchangeAlt,
  FaPlus,
  FaPenNib,
  FaQuestionCircle,
  FaSearch,
  FaTasks,
  FaThLarge,
} from 'react-icons/fa';
import { useTodoStore } from '../store/useTodoStore';
import { useMarkdownStore } from '../store/useMarkdownStore';
import { exportBackup } from '../utils/backup';
import { today } from '../utils/date';
import { AVAILABLE_WIDGETS } from '../config/widgetRegistry';

const CommandPalette = ({ close, onAddWidget, onOpenBackup, activeSection, onSelectSection, onOpenGuide, onOpenPicker }) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);

  const { addTodo, setCurrentDate: setTodoDate } = useTodoStore();
  const { setCurrentDate: setMarkdownDate } = useMarkdownStore();

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, []);

  const baseCommands = useMemo(() => {
    const nextSection = activeSection === 'widgets' ? '工作区' : '组件区';
    const commands = [
      {
        id: 'toggle-section',
        icon: FaExchangeAlt,
        label: `切换到${nextSection}`,
        keywords: ['section', 'switch', '切换'],
        action: () => {
          onSelectSection(activeSection === 'widgets' ? 'work' : 'widgets');
          close();
        },
      },
      {
        id: 'goto-widgets',
        icon: FaThLarge,
        label: '打开组件区',
        keywords: ['widgets', '组件'],
        action: () => {
          onSelectSection('widgets');
          close();
        },
      },
      {
        id: 'goto-work',
        icon: FaTasks,
        label: '打开工作区',
        keywords: ['work', 'workspace', '工作'],
        action: () => {
          onSelectSection('work');
          close();
        },
      },
      {
        id: 'goto-canvas',
        icon: FaPenNib,
        label: '打开无限画布',
        keywords: ['canvas', '画布'],
        action: () => {
          onSelectSection('canvas');
          close();
        },
      },
      {
        id: 'help',
        icon: FaQuestionCircle,
        label: '打开使用指南',
        keywords: ['help', '指南', '帮助'],
        action: () => {
          onOpenGuide();
          close();
        },
      },
      {
        id: 'widget-picker',
        icon: FaPlus,
        label: '添加桌面小组件',
        keywords: ['widgets', '组件库'],
        action: () => {
          onOpenPicker();
          close();
        },
      },
      {
        id: 'add-todo',
        icon: FaPlus,
        label: '添加任务',
        keywords: ['todo', 'task', '任务'],
        action: async (q) => {
          const text = q.replace(/^(todo|task|任务|添加任务)\s*/i, '').trim() || '新任务';
          await addTodo(text);
          onSelectSection('work');
          close();
        },
      },
      {
        id: 'goto-today',
        icon: FaCalendarAlt,
        label: '跳转到今天',
        keywords: ['today', 'date', '今天', '日期'],
        action: async () => {
          const date = today();
          await Promise.all([setTodoDate(date), setMarkdownDate(date)]);
          onSelectSection('work');
          close();
        },
      },
      {
        id: 'backup-panel',
        icon: FaDownload,
        label: '打开备份',
        keywords: ['backup', 'import', 'export', '备份', '导入', '导出'],
        action: () => {
          onOpenBackup?.();
          close();
        },
      },
      {
        id: 'export',
        icon: FaDownload,
        label: '立即导出 JSON',
        keywords: ['export', 'json', '导出'],
        action: async () => {
          await exportBackup();
          close();
        },
      },
    ];

    AVAILABLE_WIDGETS.forEach((widget) => {
      commands.push({
        id: `widget-${widget.id}`,
        icon: widget.icon,
        label: `添加组件：${widget.name}`,
        keywords: ['widget', 'add', '组件', widget.name, widget.category],
        action: () => {
          onAddWidget?.(widget);
          onSelectSection('widgets');
          close();
        },
      });
    });

    return commands;
  }, [
    activeSection,
    addTodo,
    close,
    onAddWidget,
    onOpenBackup,
    setMarkdownDate,
    onSelectSection,
    onOpenGuide,
    onOpenPicker,
    setTodoDate,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return baseCommands;
    if (/^(todo|task|任务|添加任务)\s+\S/i.test(q)) return baseCommands.filter(command => command.id === 'add-todo');

    return baseCommands.filter((command) => {
      const haystack = [command.label, ...(command.keywords || [])]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [baseCommands, query]);

  const runCommand = (command) => {
    command?.action(query);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(0, Math.min(i + 1, filtered.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      runCommand(filtered[selectedIndex]);
    } else if (e.key === 'Escape') {
      close();
    }
  };

  return (
    <div className="os-dialog-backdrop command-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
      <section className="glass-panel command-card" role="dialog" aria-modal="true" aria-label="命令面板">
        <div className="cmd-input-wrap">
          <FaSearch size={14} aria-hidden="true" />
          <input ref={inputRef} value={query} onChange={event => { setQuery(event.target.value); setSelectedIndex(0); }}
            onKeyDown={handleKeyDown} placeholder="搜索命令、输入 todo 内容或添加组件" aria-label="搜索命令" />
          <button type="button" className="ghost-btn" onClick={close} title="关闭命令面板"><kbd>ESC</kbd></button>
        </div>
        <div className="cmd-list scroll-thin">
          {filtered.length === 0 ? <p className="panel-empty">没有匹配的命令</p> : filtered.map((command, index) => {
            const Icon = command.icon;
            return (
              <button key={command.id} type="button" onClick={() => runCommand(command)} className={'cmd-item' + (index === selectedIndex ? ' is-selected' : '')}>
                <span className="cmd-item-left"><Icon size={14} />{command.label}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default CommandPalette;
