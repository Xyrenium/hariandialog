import { SponsorBanner } from '../types/news';
import { normalizeMigratedImageUrl } from './imageUtils';

export function sanitizeSponsorHttpUrl(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return '';
}

export function sanitizeSponsorImageUrl(raw?: string | null): string {
  const cleanHttp = sanitizeSponsorHttpUrl(raw);
  if (!cleanHttp) return '';
  return normalizeMigratedImageUrl(cleanHttp) || cleanHttp;
}

export function getWibTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export type SponsorScheduleStatus = 'active' | 'scheduled' | 'expired' | 'paused';

export function getSponsorScheduleStatus(
  banner: SponsorBanner,
  now: Date = new Date()
): SponsorScheduleStatus {
  if (!banner.active) return 'paused';
  const today = getWibTodayIso(now);
  const start = (banner.startDate || '').trim();
  const end = (banner.endDate || '').trim();

  if (start && today < start) return 'scheduled';
  if (end && today > end) return 'expired';
  return 'active';
}

export function isSponsorActiveNow(
  banner: SponsorBanner,
  now: Date = new Date()
): boolean {
  return getSponsorScheduleStatus(banner, now) === 'active';
}

export function getActiveBannersByPosition(
  banners: SponsorBanner[],
  position: SponsorBanner['position'],
  now: Date = new Date()
): SponsorBanner[] {
  return banners.filter(
    (banner) => banner.position === position && isSponsorActiveNow(banner, now)
  );
}

export interface ParsedYouTubeInfo {
  videoId: string;
  isShorts: boolean;
  embedUrl: string;
  thumbnailUrl: string;
}

export function parseYouTubeInfo(rawUrl?: string | null): ParsedYouTubeInfo | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  let videoId = '';
  let isShorts = false;

  if (host === 'youtu.be') {
    videoId = parsed.pathname.split('/').filter(Boolean)[0] || '';
  } else if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts[0] === 'watch') {
      videoId = parsed.searchParams.get('v') || '';
    } else if (parts[0] === 'shorts') {
      videoId = parts[1] || '';
      isShorts = true;
    } else if (parts[0] === 'embed' || parts[0] === 'live') {
      videoId = parts[1] || '';
    } else {
      videoId = parsed.searchParams.get('v') || '';
    }
  }

  const cleanId = videoId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (cleanId.length < 6) return null;

  const embedUrl = `https://www.youtube.com/embed/${cleanId}?autoplay=1&mute=1&loop=1&playlist=${cleanId}&controls=0&modestbranding=1&rel=0&playsinline=1&iv_load_policy=3`;
  return {
    videoId: cleanId,
    isShorts,
    embedUrl,
    thumbnailUrl: `https://i.ytimg.com/vi/${cleanId}/hqdefault.jpg`,
  };
}
