import { useState } from 'react';

const quotes = [
  ['少即是多，克制是设计最高级的礼貌。', 'Dieter Rams'],
  ['做出伟大工作的唯一方法，是热爱你正在做的事。', 'Steve Jobs'],
  ['只要你选择的方向是对的，慢一点也没关系。', '每日手记'],
  ['生活只能向后理解，却必须向前过。', 'Søren Kierkegaard'],
];

export default function QuoteWidget() {
  const [index, setIndex] = useState(0);
  const [quote, author] = quotes[index];
  return (
    <>
      <div className="widget-label">
        <span>Daily Quote</span>
        <button className="ghost-btn quote-next" type="button" onClick={() => setIndex(current => (current + 1) % quotes.length)}>换一句</button>
      </div>
      <blockquote className="w-quote-body">“{quote}”</blockquote>
      <span className="w-quote-author">— {author}</span>
    </>
  );
}
