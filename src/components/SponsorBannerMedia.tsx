import React from 'react';
import { SponsorBanner } from '../types/news';
import { parseYouTubeInfo, sanitizeSponsorHttpUrl } from '../utils/sponsorUtils';

interface SponsorBannerMediaProps {
  banner: SponsorBanner;
  className?: string;
}

export const SponsorBannerMedia: React.FC<SponsorBannerMediaProps> = ({
  banner,
  className = '',
}) => {
  const ytSource =
    banner.mediaType === 'youtube'
      ? banner.youtubeUrl || banner.imageUrl
      : banner.youtubeUrl || '';
  const ytInfo = parseYouTubeInfo(ytSource) || parseYouTubeInfo(banner.imageUrl);
  const safeTargetUrl = sanitizeSponsorHttpUrl(banner.targetUrl);

  if (ytInfo) {
    const aspectClass =
      banner.position === 'sidebar' && ytInfo.isShorts
        ? 'aspect-[9/16]'
        : 'aspect-video';

    return (
      <div
        className={`relative w-full overflow-hidden rounded-lg bg-black ${aspectClass} ${className}`}
      >
        <iframe
          src={ytInfo.embedUrl}
          title={banner.title || banner.clientName || 'Video Sponsor'}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          loading="lazy"
          className="h-full w-full border-0"
        />
        {safeTargetUrl && (
          <a
            href={safeTargetUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Buka tautan sponsor"
            className="absolute inset-0 z-10 block"
          />
        )}
      </div>
    );
  }

  if (!banner.imageUrl) return null;

  const imgEl = (
    <img
      src={banner.imageUrl}
      alt={banner.title || banner.clientName || 'Banner Sponsor'}
      loading="lazy"
      referrerPolicy="no-referrer"
      className="block w-full h-auto"
    />
  );

  if (safeTargetUrl) {
    return (
      <a
        href={safeTargetUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`block w-full overflow-hidden rounded-lg hover:opacity-95 transition-opacity ${className}`}
      >
        {imgEl}
      </a>
    );
  }

  return (
    <div className={`block w-full overflow-hidden rounded-lg ${className}`}>
      {imgEl}
    </div>
  );
};
