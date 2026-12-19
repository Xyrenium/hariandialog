import { AdSettings, NewsCategory, UserRole } from '../types/news';

export const NEWS_CATEGORIES: NewsCategory[] = [
  'BERITA DAERAH',
  'HUKUM DAN KRIMINAL',
  'NASIONAL',
  'EKONOMI',
  'IBUKOTA',
  'KESRA',
  'PENDIDIKAN',
  'OLAHRAGA',
  'SERBA SERBI',
];

export const ROLE_DEFAULT_TITLES: Record<UserRole, string> = {
  wartawan: 'Wartawan',
  redaktur: 'Redaktur / Editor',
  super_admin: 'Super Admin',
};

export const DEFAULT_AD_SETTINGS: AdSettings = {
  autoAdsEnabled: true,
  headerSlotActive: false,
  sidebarSlotActive: false,
  inArticleSlotActive: false,
  headerScript: '',
  sidebarScript: '',
  inArticleScript: '',
  swipeAdFrequency: 3,
  sponsorBanners: [],
};

export function formatIndonesianDate(dateInput: Date = new Date()): string {
  const dateStr = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dateInput);
  const timeStr = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
    .format(dateInput)
    .replace(/\./g, ':');
  return `${dateStr} · ${timeStr} WIB`;
}

export function formatCardCredit(author?: string): string {
  const trimmed = (author || '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'dialog') {
    return 'Harian Dialog';
  }
  return trimmed;
}

export function normalizeCategory(value: unknown): NewsCategory {
  if (typeof value === 'string') {
    const cleaned = value
      .toUpperCase()
      .replace(/[_-]+/g, ' ')
      .replace(/&/g, ' DAN ')
      .replace(/\s+/g, ' ')
      .trim();

    if ((NEWS_CATEGORIES as string[]).includes(cleaned)) {
      return cleaned as NewsCategory;
    }

    if (
      cleaned.includes('DAERAH') ||
      cleaned === 'REGIONAL' ||
      cleaned === 'NUSANTARA'
    ) {
      return 'BERITA DAERAH';
    }
    if (
      cleaned.includes('HUKUM') ||
      cleaned.includes('KRIMINAL') ||
      cleaned.includes('HUKRIM')
    ) {
      return 'HUKUM DAN KRIMINAL';
    }
    if (
      cleaned.includes('EKONOMI') ||
      cleaned.includes('BISNIS') ||
      cleaned.includes('KEUANGAN') ||
      cleaned.includes('EKOBIS')
    ) {
      return 'EKONOMI';
    }
    if (
      cleaned.includes('IBUKOTA') ||
      cleaned.includes('IBU KOTA') ||
      cleaned.includes('JAKARTA') ||
      cleaned.includes('METRO') ||
      cleaned.includes('JABODETABEK')
    ) {
      return 'IBUKOTA';
    }
    if (
      cleaned.includes('PENDIDIKAN') ||
      cleaned.includes('SEKOLAH') ||
      cleaned.includes('KAMPUS') ||
      cleaned.includes('UNIVERSITAS')
    ) {
      return 'PENDIDIKAN';
    }
    if (
      cleaned.includes('KESRA') ||
      cleaned.includes('KESEJAHTERAAN') ||
      cleaned.includes('KESEHATAN') ||
      cleaned.includes('SOSIAL')
    ) {
      return 'KESRA';
    }
    if (
      cleaned.includes('OLAHRAGA') ||
      cleaned.includes('SPORT') ||
      cleaned.includes('SEPAK BOLA')
    ) {
      return 'OLAHRAGA';
    }
    if (
      cleaned.includes('SERBA') ||
      cleaned.includes('RAGAM') ||
      cleaned.includes('HIBURAN') ||
      cleaned.includes('GAYA HIDUP') ||
      cleaned.includes('TEKNOLOGI') ||
      cleaned.includes('OTOMOTIF')
    ) {
      return 'SERBA SERBI';
    }
    if (
      cleaned.includes('NASIONAL') ||
      cleaned.includes('POLITIK') ||
      cleaned.includes('PEMERINTAH') ||
      cleaned.includes('UTAMA')
    ) {
      return 'NASIONAL';
    }
  }
  return 'NASIONAL';
}

export const CATEGORY_OR_FILTERS: Record<NewsCategory, string> = {
  'BERITA DAERAH':
    'category.ilike.%berita%daerah%,category.ilike.daerah,category.ilike.regional,category.ilike.nusantara',
  'HUKUM DAN KRIMINAL':
    'category.ilike.%hukum%,category.ilike.%kriminal%,category.ilike.%hukrim%',
  NASIONAL:
    'category.ilike.%nasional%,category.ilike.%politik%,category.ilike.%pemerintah%',
  EKONOMI:
    'category.ilike.%ekonomi%,category.ilike.%bisnis%,category.ilike.%ekobis%,category.ilike.%keuangan%',
  IBUKOTA:
    'category.ilike.%ibukota%,category.ilike.%ibu kota%,category.ilike.%ibu-kota%,category.ilike.%jakarta%,category.ilike.%metro%',
  KESRA:
    'category.ilike.%kesra%,category.ilike.%kesejahteraan%,category.ilike.%kesehatan%,category.ilike.%sosial%',
  PENDIDIKAN:
    'category.ilike.%pendidikan%,category.ilike.%sekolah%,category.ilike.%kampus%,category.ilike.%universitas%',
  OLAHRAGA:
    'category.ilike.%olahraga%,category.ilike.%sport%,category.ilike.%sepak%bola%',
  'SERBA SERBI':
    'category.ilike.%serba%,category.ilike.%ragam%,category.ilike.%hiburan%,category.ilike.%gaya hidup%,category.ilike.%teknologi%,category.ilike.%otomotif%',
};
