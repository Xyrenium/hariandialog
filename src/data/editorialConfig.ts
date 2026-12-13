import { AdSettings, NewsCategory, UserRole } from '../types/news';

export const NEWS_CATEGORIES: NewsCategory[] = [
  'BERITA DAERAH',
  'HUKUM DAN KRIMINAL',
  'NASIONAL',
  'EKONOMI',
  'IBUKOTA',
  'KESRA',
  'OLAHRAGA',
  'SERBA SERBI',
];

export const ROLE_DEFAULT_TITLES: Record<UserRole, string> = {
  wartawan: 'Wartawan',
  redaktur: 'Redaktur / Editor',
  super_admin: 'Super Admin',
};

export const DEFAULT_AD_SETTINGS: AdSettings = {
  autoAdsEnabled: false,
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
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dateInput);
}
