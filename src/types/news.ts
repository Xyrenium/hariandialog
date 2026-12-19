export type NewsCategory =
  | 'BERITA DAERAH'
  | 'HUKUM DAN KRIMINAL'
  | 'NASIONAL'
  | 'EKONOMI'
  | 'IBUKOTA'
  | 'KESRA'
  | 'PENDIDIKAN'
  | 'OLAHRAGA'
  | 'SERBA SERBI';

export type ArticleStatus = 'draft' | 'pending_review' | 'published' | 'rejected';

export type UserRole = 'wartawan' | 'redaktur' | 'super_admin';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  title: string;
}

export type ViewMode = 'frontpage' | 'article' | 'swipe' | 'admin';

export type FontSizeOption = 'kecil' | 'sedang' | 'besar';

export type AdminMenu = 'approval' | 'editor' | 'swipe-manager' | 'ig-generator' | 'ads';

export interface ArticleChecklist {
  fiveWOneH: boolean;
  photoCleared: boolean;
  swipeLengthOk: boolean;
  seoTagsReady: boolean;
}

export interface Article {
  id: string;
  slug: string;
  title: string;
  subtitle?: string;
  category: NewsCategory;
  status: ArticleStatus;
  author: string;
  authorRole: string;
  publishedAt: string;
  publishedTimestamp?: number;
  updatedAt: string;
  scheduledAt?: string;
  readTime: string;
  views: number;
  legacyViews?: number;
  totalViews?: number;
  imageUrl: string | null;
  imageUrls?: string[];
  imageCaption: string;
  visualTheme?: 'crimson' | 'charcoal' | 'amber' | 'slate';
  excerpt: string;
  swipePoints: string[];
  swipeSummary: string;
  swipeOrder: number;
  swipeActive: boolean;
  content: string[];
  tags: string[];
  editorNote?: string;
  checklist: ArticleChecklist;
  isHero?: boolean;
  isBreaking?: boolean;
}

export interface SponsorBanner {
  id: string;
  title: string;
  clientName: string;
  mediaType?: 'image' | 'youtube';
  imageUrl: string;
  youtubeUrl?: string;
  targetUrl: string;
  position: 'header' | 'sidebar' | 'swipe';
  startDate: string;
  endDate: string;
  active: boolean;
}

export interface AdSettings {
  autoAdsEnabled: boolean;
  headerScript: string;
  sidebarScript: string;
  inArticleScript: string;
  swipeAdFrequency: number;
  headerSlotActive: boolean;
  sidebarSlotActive: boolean;
  inArticleSlotActive: boolean;
  sponsorBanners: SponsorBanner[];
}

export interface IgGeneratedContent {
  source: 'gemini' | 'fallback';
  visualHeadline: string;
  keyPoints: string[];
  caption: string;
  hashtags: string[];
}

export interface ArticleStats {
  total: number;
  published: number;
  pending: number;
  draft: number;
  rejected: number;
  swipeActive: number;
  categoryCounts: Record<NewsCategory, number>;
}

