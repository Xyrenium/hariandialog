import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { FontSizeOption } from '../types/news';

interface FontSizeSelectorProps {
  fontSize: FontSizeOption;
  onChange: (size: FontSizeOption) => void;
  variant?: 'auto' | 'dark';
  compact?: boolean;
}

const FONT_SIZE_OPTIONS: {
  value: FontSizeOption;
  label: string;
  sampleClass: string;
}[] = [
  { value: 'kecil', label: 'Kecil', sampleClass: 'text-[11px]' },
  { value: 'sedang', label: 'Sedang', sampleClass: 'text-[13px]' },
  { value: 'besar', label: 'Besar', sampleClass: 'text-[15px]' },
];

export const FontSizeSelector: React.FC<FontSizeSelectorProps> = ({
  fontSize,
  onChange,
  variant = 'auto',
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const activeLabel =
    FONT_SIZE_OPTIONS.find((opt) => opt.value === fontSize)?.label || 'Sedang';

  const triggerClass =
    variant === 'dark'
      ? 'border-neutral-700 text-neutral-300 hover:bg-neutral-800 hover:text-white'
      : 'border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:border-[#C81E1E]';

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Atur ukuran huruf berita: ${activeLabel}`}
        title={`Ukuran Huruf Berita: ${activeLabel}`}
        className={`flex items-center justify-center rounded-lg border font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact
            ? 'h-[28px] w-[28px] text-[12px]'
            : 'h-8 w-8 text-xs'
        } ${triggerClass}`}
      >
        <span className="font-editorial leading-none tracking-tight">Aa</span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Pilihan Ukuran Huruf"
          className="absolute right-0 top-full z-50 mt-1.5 w-40 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#111827] p-1.5 shadow-xl"
        >
          <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
            Ukuran Huruf
          </p>
          <div className="mt-0.5 space-y-0.5">
            {FONT_SIZE_OPTIONS.map((opt) => {
              const isActive = fontSize === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isActive}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#C81E1E] text-white font-bold'
                      : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={`inline-flex w-5 items-center justify-center font-editorial font-bold leading-none ${opt.sampleClass}`}
                    >
                      A
                    </span>
                    <span>{opt.label}</span>
                  </span>
                  {isActive && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
