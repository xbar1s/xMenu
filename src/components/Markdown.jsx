import { Fragment } from 'react';

const INLINE_PATTERN = /(\*\*[^*]+\*\*|`[^`]+`)/g;

function inline(text, keyPrefix) {
  const parts = [];
  let last = 0;
  let index = 0;
  let match = INLINE_PATTERN.exec(text);
  while (match) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const token = match[0];
    if (token.startsWith('**')) parts.push(<strong key={`${keyPrefix}-b${index}`}>{token.slice(2, -2)}</strong>);
    else parts.push(<code key={`${keyPrefix}-c${index}`}>{token.slice(1, -1)}</code>);
    last = match.index + token.length;
    index += 1;
    match = INLINE_PATTERN.exec(text);
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts.map((part, partIndex) => (
    typeof part === 'string' ? <Fragment key={`${keyPrefix}-t${partIndex}`}>{part}</Fragment> : part
  ));
}

export function Markdown({ text }) {
  const lines = String(text || '').split(/\r?\n/);
  const blocks = [];
  let list = null;

  const flushList = () => {
    if (!list) return;
    blocks.push(<ul className="md-list" key={`list-${blocks.length}`}>{list}</ul>);
    list = null;
  };

  lines.forEach((raw, lineIndex) => {
    const line = raw.replace(/\s+$/, '');
    const key = `line-${lineIndex}`;
    if (!line.trim()) {
      flushList();
      return;
    }
    if (/^###\s+/.test(line)) {
      flushList();
      blocks.push(<h4 key={key}>{inline(line.replace(/^###\s+/, ''), key)}</h4>);
      return;
    }
    if (/^##\s+/.test(line)) {
      flushList();
      blocks.push(<h3 key={key}>{inline(line.replace(/^##\s+/, ''), key)}</h3>);
      return;
    }
    if (/^#\s+/.test(line)) {
      flushList();
      blocks.push(<h2 key={key}>{inline(line.replace(/^#\s+/, ''), key)}</h2>);
      return;
    }
    const bullet = line.match(/^(\s*)-\s+(.*)$/);
    if (bullet) {
      const depth = Math.min(2, Math.floor(bullet[1].replace(/\t/g, '  ').length / 2));
      if (!list) list = [];
      list.push(
        <li key={key} className={depth ? `is-depth-${depth}` : undefined}>
          {inline(bullet[2], key)}
        </li>,
      );
      return;
    }
    flushList();
    blocks.push(<p key={key}>{inline(line, key)}</p>);
  });

  flushList();
  return <div className="markdown-body">{blocks}</div>;
}
