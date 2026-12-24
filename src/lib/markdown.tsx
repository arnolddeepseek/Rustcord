import type { ReactNode } from "react";

const INLINE_PATTERN = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|@[A-Za-zА-Яа-яЁё0-9_.]+)/g;

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(INLINE_PATTERN.source, "g");
  let index = 0;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${index++}`;
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code className="md-inline-code" key={key}>
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith("@")) {
      nodes.push(
        <span className="md-mention" key={key}>
          {token}
        </span>,
      );
    } else {
      nodes.push(token);
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

/**
 * Лёгкий безопасный рендерер разметки сообщений:
 * **жирный**, *курсив*, `код`, блоки ```...``` и @упоминания.
 */
export function RichText({ content }: { content: string }) {
  const blocks = content.split("```");
  return (
    <>
      {blocks.map((block, blockIndex) => {
        if (blockIndex % 2 === 1) {
          const withoutLang = block.replace(/^[A-Za-z0-9_+-]*\n/, "").replace(/\n$/, "");
          return (
            <pre className="md-codeblock" key={`block-${blockIndex}`}>
              <code>{withoutLang}</code>
            </pre>
          );
        }
        if (!block) return null;
        const lines = block.split("\n");
        return (
          <span key={`text-${blockIndex}`}>
            {lines.map((line, lineIndex) => (
              <span key={`line-${lineIndex}`}>
                {renderInline(line, `${blockIndex}-${lineIndex}`)}
                {lineIndex < lines.length - 1 ? "\n" : null}
              </span>
            ))}
          </span>
        );
      })}
    </>
  );
}
