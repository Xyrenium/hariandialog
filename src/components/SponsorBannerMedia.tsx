import React, { useEffect, useMemo, useState } from 'react';
import { SponsorBanner } from '../types/news';
import { parseYouTubeInfo, sanitizeSponsorHttpUrl } from '../utils/sponsorUtils';
import { buildImageCandidates } from '../utils/imageUtils';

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
  const [imgAttempt, setImgAttempt] = useState(0);

  const imageCandidates = useMemo(
    () => (banner.imageUrl ? buildImageCandidates(banner.imageUrl) : []),
    [banner.imageUrl]
  );

  useEffect(() => {
    setImgAttempt(0);
  }, [banner.imageUrl]);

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

  const activeImgSrc = imageCandidates[imgAttempt] || '';
  if (!activeImgSrc) return null;

  const imgEl = (
    <img
      src={activeImgSrc}
      alt={banner.title || banner.clientName || 'Banner Sponsor'}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={(e) => {
        if (imgAttempt >= imageCandidates.length - 1) {
          e.currentTarget.onerror = null;
        }
        setImgAttempt((prev) => prev + 1);
      }}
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
