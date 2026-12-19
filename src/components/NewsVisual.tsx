import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Article } from '../types/news';
import {
  isRemotePlaceholderImageUrl,
  LOCAL_PLACEHOLDER_IMAGE,
  normalizeMigratedImageUrl,
} from '../utils/imageUtils';
import { CUSTOM_LOGO_PATH } from './BrandLogo';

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

/**
 * Overlay logo Harian Dialog di atas background lokal /images/placeholder.jpg.
 * 100% aset statis lokal (/public), sehingga tidak mengirim request ke Supabase Storage.
 */
const PlaceholderLogoOverlay: React.FC<{ compact?: boolean }> = ({
  compact = false,
}) => {
  const [logoFailed, setLogoFailed] = useState(false);

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-gradient-to-t from-black/45 via-black/15 to-black/25 p-3">
      {!logoFailed ? (
        <div
          className={`flex items-center justify-center rounded-xl bg-white/95 shadow-lg ring-1 ring-white/40 ${
            compact ? 'px-2.5 py-1.5 rounded-lg' : 'px-4 py-2 sm:px-5 sm:py-2.5'
          }`}
        >
          <img
            src={CUSTOM_LOGO_PATH}
            alt="Harian Dialog"
            loading="lazy"
            decoding="async"
            onError={(e) => {
              e.currentTarget.onerror = null;
              setLogoFailed(true);
            }}
            className={`w-auto object-contain select-none ${
              compact ? 'h-6 sm:h-7 max-w-[92px]' : 'h-10 sm:h-14 max-w-[190px]'
            }`}
          />
        </div>
      ) : (
        <span
          className={`rounded-lg bg-[#C81E1E] font-editorial font-bold text-white shadow-lg ${
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-4 py-1.5 text-sm sm:text-base'
          }`}
        >
          Harian Dialog
        </span>
      )}
    </div>
  );
};

/**
 * Komponen gambar berita dengan fallback lokal `/images/placeholder.jpg` + logo Harian Dialog
 * dan proteksi anti-loop `onError` (mengganti src paling banyak 1 kali per gambar).
 */
const SafeArticleImg: React.FC<{
  src: string;
  alt: string;
  className?: string;
  compact?: boolean;
}> = ({ src, alt, className = '', compact = false }) => {
  const initialSrc =
    src && !isRemotePlaceholderImageUrl(src) ? src : LOCAL_PLACEHOLDER_IMAGE;
  const [imgSrc, setImgSrc] = useState<string>(initialSrc);
  const [hasFallenBack, setHasFallenBack] = useState<boolean>(
    initialSrc === LOCAL_PLACEHOLDER_IMAGE
  );

  useEffect(() => {
    const nextSrc =
      src && !isRemotePlaceholderImageUrl(src) ? src : LOCAL_PLACEHOLDER_IMAGE;
    setImgSrc(nextSrc);
    setHasFallenBack(nextSrc === LOCAL_PLACEHOLDER_IMAGE);
  }, [src]);

  const handleError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    // Pastikan handler onError hanya mengganti src SATU kali (cegah infinite retry loop)
    if (hasFallenBack || imgSrc === LOCAL_PLACEHOLDER_IMAGE) {
      e.currentTarget.onerror = null;
      return;
    }
    setHasFallenBack(true);
    setImgSrc(LOCAL_PLACEHOLDER_IMAGE);
  };

  return (
    <>
      <img
        src={imgSrc}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={handleError}
        className={className}
      />
      {(hasFallenBack || imgSrc === LOCAL_PLACEHOLDER_IMAGE) && (
        <PlaceholderLogoOverlay compact={compact} />
      )}
    </>
  );
};

export const NewsVisual: React.FC<NewsVisualProps> = ({
  article,
  className = '',
  aspectClass = 'aspect-[4/3]',
  compact = false,
  autoSlide = false,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const slides = useMemo(() => {
    const raw = [
      ...(Array.isArray(article.imageUrls) ? article.imageUrls : []),
      ...(article.imageUrl ? [article.imageUrl] : []),
    ]
      .map((u) => normalizeMigratedImageUrl(String(u ?? '')))
      .filter((u) => Boolean(u) && !isRemotePlaceholderImageUrl(u));
    return Array.from(new Set(raw)).slice(0, 4);
  }, [article.imageUrl, article.imageUrls]);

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
          className={`relative w-full overflow-hidden bg-[#1E293B] ${aspectClass} ${className}`}
        >
          <SafeArticleImg
            src={slides[0]}
            alt={article.title}
            compact={compact}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          {slides.length > 1 && (
            <span className="absolute right-2 bottom-2 z-10 rounded-md bg-black/70 px-2 py-0.5 font-mono-tabular text-[10px] font-bold text-white backdrop-blur-xs">
              1/{slides.length} Foto
            </span>
          )}
        </div>
      );
    }

    const safeIdx = activeIndex % slides.length;

    return (
      <div
        className={`group/carousel relative w-full overflow-hidden bg-[#1E293B] ${aspectClass} ${className}`}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
      >
        <div
          className="flex h-full w-full transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${safeIdx * 100}%)` }}
        >
          {slides.map((slideUrl, idx) => (
            <div key={slideUrl} className="relative h-full w-full shrink-0">
              <SafeArticleImg
                src={slideUrl}
                alt={`${article.title} — Foto ${idx + 1}`}
                compact={compact}
                className="absolute inset-0 h-full w-full object-cover"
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
          {slides.map((slideUrl, idx) => (
            <button
              key={slideUrl}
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

  // Fallback statis lokal (/images/placeholder.jpg + /logo/logodialog.png) tanpa request ke Supabase Storage
  return (
    <div
      className={`relative overflow-hidden bg-[#1E293B] ${aspectClass} ${className}`}
    >
      <img
        src={LOCAL_PLACEHOLDER_IMAGE}
        alt={article.title}
        loading="lazy"
        decoding="async"
        onError={(e) => {
          e.currentTarget.onerror = null;
        }}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <PlaceholderLogoOverlay compact={compact} />
    </div>
  );
};
