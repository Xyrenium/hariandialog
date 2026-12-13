import React, { useState } from 'react';
import { Newspaper } from 'lucide-react';
import { Article } from '../types/news';

interface NewsVisualProps {
  article: Pick<Article, 'title' | 'category' | 'imageUrl' | 'visualTheme'>;
  className?: string;
  aspectClass?: string;
  compact?: boolean;
}

export const NewsVisual: React.FC<NewsVisualProps> = ({
  article,
  className = '',
  aspectClass = 'aspect-[4/3]',
  compact = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (article.imageUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-neutral-200 dark:bg-neutral-800 ${aspectClass} ${className}`}>
        <img
          src={article.imageUrl}
          alt={article.title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const theme = article.visualTheme || 'crimson';
  const palette = {
    crimson: 'from-[#8B1111] via-[#C81E1E] to-[#111827]',
    amber: 'from-[#9A3412] via-[#EA580C] to-[#1E293B]',
    charcoal: 'from-[#111827] via-[#1F2937] to-[#374151]',
    slate: 'from-[#0F172A] via-[#1E293B] to-[#C81E1E]',
  }[theme];

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${palette} text-white flex flex-col justify-between p-4 ${aspectClass} ${className}`}
    >
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-15"
        viewBox="0 0 400 300"
        fill="none"
      >
        <circle cx="340" cy="40" r="110" stroke="white" strokeWidth="1.5" />
        <circle cx="340" cy="40" r="72" stroke="white" strokeWidth="1" strokeDasharray="4 4" />
        <path d="M0 240 L120 185 L210 215 L310 130 L400 160" stroke="white" strokeWidth="2" />
        <line x1="24" y1="24" x2="24" y2="276" stroke="white" strokeWidth="1" />
      </svg>

      <div className="relative z-10 flex items-center justify-between text-[11px] font-semibold tracking-wider uppercase text-white/80">
        <span>Laporan Redaksi</span>
        <Newspaper className="h-4 w-4 text-white/75" />
      </div>

      {!compact && (
        <div className="relative z-10">
          <p className="text-[11px] uppercase tracking-wider text-orange-200 font-semibold mb-1">
            {article.category}
          </p>
          <p className="font-editorial text-sm sm:text-base font-semibold leading-snug line-clamp-2 text-white">
            {article.title}
          </p>
        </div>
      )}
    </div>
  );
};
