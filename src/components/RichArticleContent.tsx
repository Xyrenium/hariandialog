import React from 'react';
import {
  ArticleContentBlock,
  canUseDropCap,
  parseArticleBlocks,
} from '../utils/articleFormat';

const INLINE_TOKEN_REGEX =
  /(\*\*\*[^*\n]+?\*\*\*|\*\*[^*\n]+?\*\*|(?<!\w)\*[^*\n]+?\*(?!\w))/g;

export function renderInlineFormatting(text: string): React.ReactNode[] {
  if (!text) return [];
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let keyCounter = 0;
  INLINE_TOKEN_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = INLINE_TOKEN_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('***') && token.endsWith('***') && token.length > 6) {
      nodes.push(
        <strong key={`bi-${keyCounter++}`} className="font-bold text-neutral-950 dark:text-white">
          <em className="italic">{token.slice(3, -3)}</em>
        </strong>
      );
    } else if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      nodes.push(
        <strong key={`b-${keyCounter++}`} className="font-bold text-neutral-950 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      nodes.push(
        <em key={`i-${keyCounter++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = INLINE_TOKEN_REGEX.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

interface RichArticleContentProps {
  paragraphs?: string[];
  blocks?: ArticleContentBlock[];
  dropCapFirstParagraph?: boolean;
  compact?: boolean;
  className?: string;
}

export const RichArticleContent: React.FC<RichArticleContentProps> = ({
  paragraphs,
  blocks,
  dropCapFirstParagraph = false,
  compact = false,
  className = '',
}) => {
  const resolvedBlocks = blocks ?? parseArticleBlocks(paragraphs ?? []);
  let dropCapApplied = false;

  return (
    <div className={className || (compact ? 'space-y-2.5' : 'space-y-5')}>
      {resolvedBlocks.map((block, index) => {
        if (block.type === 'heading') {
          return (
            <h2
              key={`h-${index}`}
              className={
                compact
                  ? 'mt-3 font-editorial text-sm font-bold leading-snug text-neutral-900 dark:text-white border-l-2 border-[#C81E1E] pl-2.5'
                  : 'pt-3 font-editorial text-xl sm:text-2xl font-bold leading-snug text-neutral-900 dark:text-white border-b border-neutral-200 dark:border-neutral-800 pb-1.5'
              }
            >
              {renderInlineFormatting(block.text)}
            </h2>
          );
        }

        if (block.type === 'quote') {
          return (
            <blockquote
              key={`q-${index}`}
              className={
                compact
                  ? 'border-l-2 border-[#C81E1E] bg-neutral-100/80 dark:bg-neutral-800/60 px-3 py-2 font-editorial italic text-xs text-neutral-700 dark:text-neutral-200 rounded-r-md whitespace-pre-line'
                  : 'my-4 border-l-4 border-[#C81E1E] bg-neutral-50 dark:bg-neutral-900/70 px-5 py-4 font-editorial italic text-base sm:text-lg leading-relaxed text-neutral-800 dark:text-neutral-100 rounded-r-lg whitespace-pre-line'
              }
            >
              {renderInlineFormatting(block.text)}
            </blockquote>
          );
        }

        if (block.type === 'list') {
          return (
            <ul
              key={`ul-${index}`}
              className={
                compact
                  ? 'list-disc pl-5 space-y-1 text-neutral-700 dark:text-neutral-200 marker:text-[#C81E1E]'
                  : 'list-disc pl-6 space-y-2 text-neutral-800 dark:text-neutral-200 marker:text-[#C81E1E]'
              }
            >
              {block.items.map((item, itemIdx) => (
                <li key={`li-${index}-${itemIdx}`} className="leading-relaxed">
                  {renderInlineFormatting(item)}
                </li>
              ))}
            </ul>
          );
        }

        const shouldDropCap =
          dropCapFirstParagraph &&
          !dropCapApplied &&
          index === 0 &&
          canUseDropCap(block.text);
        if (shouldDropCap) {
          dropCapApplied = true;
        }

        return (
          <p
            key={`p-${index}`}
            className={
              shouldDropCap
                ? 'whitespace-pre-line first-letter:float-left first-letter:mr-3 first-letter:mt-1 first-letter:font-editorial first-letter:text-5xl first-letter:font-bold first-letter:text-[#C81E1E]'
                : 'whitespace-pre-line'
            }
          >
            {renderInlineFormatting(block.text)}
          </p>
        );
      })}
    </div>
  );
};
