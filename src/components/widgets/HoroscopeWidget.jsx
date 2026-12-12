import React, { useEffect, useState } from 'react';
import { getSetting, setSetting } from '../../data/localDb';

const SIGNS = [
  { val: '白羊座', date: '3.21-4.19' },
  { val: '金牛座', date: '4.20-5.20' },
  { val: '双子座', date: '5.21-6.21' },
  { val: '巨蟹座', date: '6.22-7.22' },
  { val: '狮子座', date: '7.23-8.22' },
  { val: '处女座', date: '8.23-9.22' },
  { val: '天秤座', date: '9.23-10.23' },
  { val: '天蝎座', date: '10.24-11.22' },
  { val: '射手座', date: '11.23-12.21' },
  { val: '摩羯座', date: '12.22-1.19' },
  { val: '水瓶座', date: '1.20-2.18' },
  { val: '双鱼座', date: '2.19-3.20' },
];

const summaries = [
  '适合处理积压任务，把复杂的事情拆成小步骤会更顺。',
  '直觉很敏锐，适合做需要判断力的选择。',
  '沟通会带来新的线索，别急着把想法收起来。',
  '适合整理环境，也适合重新规划接下来几天。',
  '能量稳定，专注在一件最重要的事上会很有效。',
  '今天更适合慢一点，稳定节奏比冲刺更重要。',
];

const makeDailyData = (signName) => {
  const date = new Date().toDateString();
  let seed = 0;
  const str = signName + date;
  for (let i = 0; i < str.length; i += 1) {
    seed = str.charCodeAt(i) + ((seed << 5) - seed);
  }
  const rnd = () => {
    const x = Math.sin(seed += 1) * 10000;
    return x - Math.floor(x);
  };

  return {
    summary: summaries[Math.floor(rnd() * summaries.length)],
    luckyColor: ['蓝色', '绿色', '银色', '白色', '金色', '紫色'][Math.floor(rnd() * 6)],
    luckyNumber: Math.floor(rnd() * 9 + 1),
    scores: {
      love: Math.floor(rnd() * 35 + 60),
      work: Math.floor(rnd() * 42 + 55),
      money: Math.floor(rnd() * 45 + 45),
      health: Math.floor(rnd() * 30 + 68),
    },
  };
};

export default function HoroscopeWidget() {
  const [sign, setSign] = useState('天秤座');
  useEffect(() => {
    let active = true;
    (async () => {
      const stored = await getSetting('horoscopeSign');
      if (active) setSign(stored || localStorage.getItem('glass_sign') || '天秤座');
    })().catch(() => {});
    return () => { active = false; };
  }, []);
  const data = makeDailyData(sign);
  const rows = [
    ['专注', data.scores.work],
    ['灵感', data.scores.love],
    ['运势', Math.round((data.scores.money + data.scores.health) / 2)],
  ];

  return (
    <>
      <div className="widget-label">
        <span>Fortune</span>
        <select className="w-horo-select" aria-label="星座" value={sign} onChange={event => {
          const value = event.target.value;
          setSign(value);
          void setSetting('horoscopeSign', value);
        }}>
          {SIGNS.map(item => <option key={item.val} value={item.val} title={item.date}>{item.val}</option>)}
        </select>
      </div>
      <div className="w-horo-bars">
        {rows.map(([label, value]) => (
          <div className="w-horo-row" key={label}><span>{label}</span><div className="w-horo-track"><div className="w-horo-fill" style={{ transform: 'scaleX(' + value / 100 + ')' }} /></div><span>{value}</span></div>
        ))}
      </div>
      <p className="w-horo-tip" title={'幸运色 ' + data.luckyColor + ' · 幸运数字 ' + data.luckyNumber}>{data.summary}</p>
    </>
  );
}
