import React, { useEffect, useRef } from 'react';
import { cmsService } from '../services/cmsService';
import { isCommonCrawlerUserAgent } from '../utils/viewFormat';

export interface TrackedViewsResult {
  views?: number;
  legacyViews?: number;
  totalViews?: number;
}

interface UseArticleViewTrackerOptions {
  articleId: string;
  slug: string;
  enabled?: boolean;
  cooldownMs?: number;
  delayMs?: number;
  onTracked?: (result: TrackedViewsResult) => void;
}

const DEFAULT_COOLDOWN_MS = 10 * 60 * 1000; // 10 menit per artikel dalam 1 sesi
const inFlightViewKeys = new Set<string>();

function hasRecentSessionView(key: string, cooldownMs: number): boolean {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return false;
    const viewedAt = Number(raw);
    return Number.isFinite(viewedAt) && Date.now() - viewedAt < cooldownMs;
  } catch {
    return false;
  }
}

function markSessionView(key: string): void {
  try {
    window.sessionStorage.setItem(key, String(Date.now()));
  } catch {
    // Abaikan bila sessionStorage dibatasi
  }
}

/**
 * Hook pelacakan pembaca artikel berbasis atomic RPC (`increment_article_views`),
 * aman dari double-trigger React StrictMode (in-flight lock), refresh singkat (sessionStorage),
 * serta bot/crawler umum. Hanya menandai sesi setelah pencatatan benar-benar berhasil.
 */
export function useArticleViewTracker({
  articleId,
  slug,
  enabled = true,
  cooldownMs = DEFAULT_COOLDOWN_MS,
  delayMs = 0,
  onTracked,
}: UseArticleViewTrackerOptions): void {
  const onTrackedRef = useRef(onTracked);
  onTrackedRef.current = onTracked;

  useEffect(() => {
    if (!enabled) return;
    const cleanKey = (slug || articleId || '').trim();
    if (!cleanKey) return;

    if (typeof navigator !== 'undefined' && isCommonCrawlerUserAgent(navigator.userAgent)) {
      return;
    }

    const storageKey = `hd_viewed_article_${cleanKey}`;
    if (typeof window !== 'undefined' && hasRecentSessionView(storageKey, cooldownMs)) {
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;

    const executeTrack = () => {
      if (cancelled) return;
      if (typeof window !== 'undefined' && hasRecentSessionView(storageKey, cooldownMs)) {
        return;
      }
      if (inFlightViewKeys.has(cleanKey)) {
        return;
      }

      inFlightViewKeys.add(cleanKey);
      cmsService
        .incrementArticleViewsAsync(articleId, slug)
        .then((res) => {
          if (res.skippedBot) {
            markSessionView(storageKey);
            return;
          }
          if (res.totalViews !== undefined) {
            markSessionView(storageKey);
            if (!cancelled) {
              onTrackedRef.current?.({
                views: res.views,
                legacyViews: res.legacyViews,
                totalViews: res.totalViews,
              });
            }
          }
        })
        .catch(() => {
          // Non-critical analytics error — sengaja tidak menandai sessionStorage agar bisa dicoba ulang
        })
        .finally(() => {
          inFlightViewKeys.delete(cleanKey);
        });
    };

    if (delayMs > 0) {
      timerId = window.setTimeout(executeTrack, delayMs);
    } else {
      executeTrack();
    }

    return () => {
      cancelled = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    };
  }, [articleId, slug, enabled, cooldownMs, delayMs]);
}

interface ArticleViewTrackerProps extends UseArticleViewTrackerOptions {}

export const ArticleViewTracker: React.FC<ArticleViewTrackerProps> = (props) => {
  useArticleViewTracker(props);
  return null;
};
