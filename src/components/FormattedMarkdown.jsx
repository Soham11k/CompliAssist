import './FormattedMarkdown.css';

/**
 * Lightweight markdown-ish rendering (**bold**, bullets, numbered lines, ## headings).
 * Matches assistant bubble behaviour for consistent AI copy.
 */
export function FormattedMarkdown({ text, className = '' }) {
  const lines = String(text || '').split('\n');
  return (
    <div className={`formatted-markdown ${className}`.trim()}>
      {lines.map((line, i) => {
        if (!line.trim()) return <br key={i} />;
        if (line.startsWith('## ')) {
          return (
            <h3 key={i} className="formatted-markdown__h3">
              {line.slice(3)}
            </h3>
          );
        }
        const parts = line.split(/\*\*(.+?)\*\*/g);
        const formatted = parts.map((part, j) =>
          j % 2 === 1 ? <strong key={j}>{part}</strong> : part,
        );
        if (line.startsWith('•') || line.startsWith('⛔') || line.match(/^\d+\./)) {
          return (
            <div key={i} className="formatted-markdown__bullet message-bullet">
              {formatted}
            </div>
          );
        }
        return <p key={i}>{formatted}</p>;
      })}
    </div>
  );
}
