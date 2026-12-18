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
  onTracked?: (result: TrackedViewsResult) => void;
}

const DEFAULT_COOLDOWN_MS = 30 * 60 * 1000; // 30 menit per slug dalam 1 sesi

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
 * aman dari double-trigger React StrictMode (useRef), refresh singkat (sessionStorage),
 * serta bot/crawler umum.
 */
export function useArticleViewTracker({
  articleId,
  slug,
  enabled = true,
  cooldownMs = DEFAULT_COOLDOWN_MS,
  onTracked,
}: UseArticleViewTrackerOptions): void {
  const triggeredKeysRef = useRef<Set<string>>(new Set());
  const onTrackedRef = useRef(onTracked);
  onTrackedRef.current = onTracked;

  useEffect(() => {
    if (!enabled) return;
    const cleanKey = (slug || articleId || '').trim();
    if (!cleanKey) return;

    if (typeof navigator !== 'undefined' && isCommonCrawlerUserAgent(navigator.userAgent)) {
      return;
    }

    if (triggeredKeysRef.current.has(cleanKey)) {
      return;
    }

    const storageKey = `hd_viewed_article_${cleanKey}`;
    if (typeof window !== 'undefined' && hasRecentSessionView(storageKey, cooldownMs)) {
      triggeredKeysRef.current.add(cleanKey);
      return;
    }

    triggeredKeysRef.current.add(cleanKey);
    markSessionView(storageKey);

    let cancelled = false;
    cmsService
      .incrementArticleViewsAsync(articleId, slug)
      .then((res) => {
        if (cancelled) return;
        if (res.totalViews !== undefined) {
          onTrackedRef.current?.({
            views: res.views,
            legacyViews: res.legacyViews,
            totalViews: res.totalViews,
          });
        }
      })
      .catch(() => {
        // Non-critical analytics error
      });

    return () => {
      cancelled = true;
    };
  }, [articleId, slug, enabled, cooldownMs]);
}

interface ArticleViewTrackerProps extends UseArticleViewTrackerOptions {}

export const ArticleViewTracker: React.FC<ArticleViewTrackerProps> = (props) => {
  useArticleViewTracker(props);
  return null;
};
