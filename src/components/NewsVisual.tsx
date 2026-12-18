import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Newspaper } from 'lucide-react';
import { Article } from '../types/news';
import { buildImageCandidates } from '../utils/imageUtils';

interface NewsVisualProps {
  article: Pick<
    Article,
    'title' | 'category' | 'imageUrl' | 'imageUrls' | 'visualTheme'
  >;
  className?: string;
  aspectClass?: string;
  compact?: boolean;
  autoSlide?: boolean;
}

export const NewsVisual: React.FC<NewsVisualProps> = ({
  article,
  className = '',
  aspectClass = 'aspect-[4/3]',
  compact = false,
  autoSlide = false,
}) => {
  const [attemptByUrl, setAttemptByUrl] = useState<Record<string, number>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const rawSlides = useMemo(() => {
    const raw = [
      ...(Array.isArray(article.imageUrls) ? article.imageUrls : []),
      ...(article.imageUrl ? [article.imageUrl] : []),
    ]
      .map((u) => String(u).trim())
      .filter(Boolean);
    return Array.from(new Set(raw)).slice(0, 4);
  }, [article.imageUrl, article.imageUrls]);

  useEffect(() => {
    setAttemptByUrl({});
  }, [article.imageUrl, article.imageUrls]);

  const slides = useMemo(() => {
    return rawSlides
      .map((originalUrl) => {
        const candidates = buildImageCandidates(originalUrl);
        const attempt = attemptByUrl[originalUrl] ?? 0;
        const resolvedSrc = candidates[attempt];
        if (!resolvedSrc) return null;
        return { originalUrl, resolvedSrc };
      })
      .filter((item): item is { originalUrl: string; resolvedSrc: string } => Boolean(item));
  }, [rawSlides, attemptByUrl]);

  const handleImageError = (originalUrl: string) => {
    setAttemptByUrl((prev) => ({
      ...prev,
      [originalUrl]: (prev[originalUrl] ?? 0) + 1,
    }));
  };

  useEffect(() => {
    setActiveIndex(0);
  }, [article.title, slides.length]);

  useEffect(() => {
    if (!autoSlide || slides.length <= 1 || isPaused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [autoSlide, slides.length, isPaused]);

  if (slides.length > 0) {
    const showCarousel = autoSlide && slides.length > 1;

    if (!showCarousel) {
      return (
        <div
          className={`relative overflow-hidden bg-neutral-200 dark:bg-neutral-800 ${aspectClass} ${className}`}
        >
          <img
            src={slides[0].resolvedSrc}
            alt={article.title}
            referrerPolicy="no-referrer"
            onError={() => handleImageError(slides[0].originalUrl)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          {slides.length > 1 && (
            <span className="absolute right-2 bottom-2 rounded-md bg-black/70 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-white backdrop-blur-xs">
              1/{slides.length} Foto
            </span>
          )}
        </div>
      );
    }

    const safeIdx = activeIndex % slides.length;

    return (
      <div
        className={`group/carousel relative overflow-hidden bg-neutral-200 dark:bg-neutral-800 ${aspectClass} ${className}`}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
      >
        <div
          className="flex h-full w-full transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${safeIdx * 100}%)` }}
        >
          {slides.map((slide, idx) => (
            <div key={slide.originalUrl} className="h-full w-full shrink-0">
              <img
                src={slide.resolvedSrc}
                alt={`${article.title} — Foto ${idx + 1}`}
                referrerPolicy="no-referrer"
                onError={() => handleImageError(slide.originalUrl)}
                className="h-full w-full object-cover"
              />
            </div>
          ))}
        </div>

        {/* Slide counter */}
        <span className="absolute right-3 top-3 z-10 rounded-full bg-black/65 px-2.5 py-0.5 font-mono-tabular text-[11px] font-bold text-white backdrop-blur-xs">
          {safeIdx + 1} / {slides.length}
        </span>

        {/* Prev / Next arrows */}
        <button
          type="button"
          aria-label="Foto sebelumnya"
          onClick={() =>
            setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length)
          }
          className="absolute left-3 top-1/2 z-10 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white opacity-80 transition hover:bg-black/80 hover:opacity-100 cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Foto berikutnya"
          onClick={() => setActiveIndex((prev) => (prev + 1) % slides.length)}
          className="absolute right-3 top-1/2 z-10 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white opacity-80 transition hover:bg-black/80 hover:opacity-100 cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        {/* Dot indicators */}
        <div className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 backdrop-blur-xs">
          {slides.map((slide, idx) => (
            <button
              key={slide.originalUrl}
              type="button"
              aria-label={`Lihat foto ${idx + 1}`}
              onClick={() => setActiveIndex(idx)}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === safeIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/55 hover:bg-white/80'
              }`}
            />
          ))}
        </div>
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
