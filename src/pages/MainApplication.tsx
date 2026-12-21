import LiveIntelligence from './LiveIntelligence';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import LiveForYou from './LiveForYou';
import { useLiveLibrary, LiveLibrary, LibraryControls } from './LiveLibrary';
import { animeAPI, getErrorMessage, searchAPI } from '../services/api';
import { LiveExploreGrid, type ExploreAnime } from './LiveExplore';
import { useLocation, useNavigate } from 'react-router-dom';
import { LiveAnimeDetails, LiveTitleResults } from './LiveCatalog';
import { ArtworkProvider, useArtwork, LiveAnimeRow } from './LiveHomepage';
import { cmsService, type SpotlightItem, type SiteSettings } from '../services/cms.service';
import { getSpotlightImage } from '../config/media';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search, Sparkles, Compass, BookMarked, MessageSquare, Cpu, User, Info,
  Star, Plus, Check, Heart, ChevronRight, ChevronLeft, SlidersHorizontal,
  ArrowUpRight, Layers, Database, Brain, Zap, Shield, Eye, EyeOff,
  LogOut, LogIn, Trash2, LayoutGrid, List, Activity, Clock, Terminal,
  GitBranch, ExternalLink, AlertCircle, CheckCircle2, RefreshCw, X,
  BookOpen, Award, BarChart3, Filter, Send, ChevronDown, ChevronUp,
  HelpCircle, Lock, Mail, UserPlus, PlayCircle
} from 'lucide-react';

/**
 * ============================================================================
 * RENIME 2.0 — "Your Anime Universe. Reimagined."
 * Single-File Interactive Production Preview (React + TypeScript + Tailwind)
 * ============================================================================
 * NOTE ON DATA & BACKEND:
 * - API client configuration targets `http://127.0.0.1:8000/api` (FastAPI + pgvector).
 * - Because this interactive preview runs standalone in the browser without a live
 *   local FastAPI server, curated sample/mock catalog records and verified benchmark
 *   numbers are clearly labeled and power every interactive workflow cleanly.
 * - Strictly discovery, library management, and AI explainability—zero fake video players.
 */

// ----------------------------------------------------------------------------
// 1. TYPES & API CONTRACT DEFINITIONS (Mirroring FastAPI OpenAPI Schema)
// ----------------------------------------------------------------------------

type WatchStatus = 'Watching' | 'Completed' | 'Plan to Watch' | 'On Hold' | 'Dropped';
type SearchDepth = 'fast' | 'balanced' | 'deep';
type PageRoute =
  | 'home'
  | 'explore'
  | 'details'
  | 'for-you'
  | 'library'
  | 'ai'
  | 'intelligence'
  | 'profile'
  | 'login'
  | 'about';

interface ModelContribution {
  hybridV3: number;
  collaborative: number;
  transformer: number;
  tfidf: number;
  metadata: number;
}

interface AnimeRecord {
  id: number;
  title: string;
  originalTitle: string;
  score: number;
  ratingCount: string;
  year: number;
  type: 'TV' | 'Movie' | 'OVA' | 'Special';
  episodes: number;
  duration: string;
  contentRating: string;
  source: string;
  studios: string[];
  producers: string[];
  genres: string[];
  themes: string[];
  synopsis: string;
  posterGradient: string;
  bannerGradient?: string;
  accentHue: string;
  hasBannerArt: boolean;
  popularityRank: number;
  isLatest?: boolean;
  isTopRated?: boolean;
  isPopular?: boolean;
  semanticTags: string[];
  similarIds: number[];
  modelBreakdown: ModelContribution;
}

interface SpotlightHero {
  id: number | null;
  animeId: number | null;
  title: string;
  originalTitle: string;
  score: number | null;
  scoreSource: string | null;
  year: number | null;
  contentType: SpotlightItem['content_type'];
  episodes: number | null;
  studios: string[];
  genres: string[];
  themes: string[];
  synopsis: string;
  imageUrl: string;
  externalUrl: string | null;
  customMetadata: Record<string, unknown>;
}

function toSpotlightHero(item: SpotlightItem): SpotlightHero {
  const metadata = item.custom_metadata ?? {};
  const anime = item.anime ?? null;
  const metadataYear =
    typeof metadata.year === 'number'
      ? metadata.year
      : typeof metadata.year === 'string' && metadata.year.trim()
        ? Number(metadata.year)
        : Number.NaN;
  return {
    id: item.id,
    animeId: item.anime_id,
    title: item.title,
    originalTitle:
      (typeof metadata.original_title === 'string' && metadata.original_title)
      || anime?.original_title
      || anime?.title
      || item.title,
    score: item.score !== undefined ? item.score : anime?.score ?? null,
    scoreSource:
      item.score_source !== undefined
        ? item.score_source
        : anime?.score_source ?? null,
    year:
      item.year
      ?? (Number.isInteger(metadataYear) ? metadataYear : null)
      ?? anime?.year
      ?? null,
    contentType: item.content_type,
    episodes: item.episodes ?? anime?.episodes ?? null,
    studios: item.studios ?? anime?.studios ?? [],
    genres: item.genres ?? anime?.genres ?? [],
    themes: [],
    synopsis: item.description ?? anime?.synopsis ?? '',
    imageUrl: item.image_url,
    externalUrl: item.external_url,
    customMetadata: metadata,
  };
}

interface LibraryEntry {
  animeId: number;
  status: WatchStatus;
  userRating: number | null;
  isFavorite: boolean;
  updatedAt: string;
}

interface EvaluationRow {
  model: string;
  precision10: number;
  recall10: number;
  ndcg10: number;
  hitRate10: number;
  tag: string;
  highlight?: boolean;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  latencyMs?: number;
  mode?: 'general' | 'personalized';
  spoilerFree?: boolean;
  citedAnimeIds?: number[];
  liveSources?: {anime_id:number;title:string;source_id?:string;poster_url?:string|null;score?:number|null;year?:number|null;type?:string}[];
  citations?: string[];
}

// ----------------------------------------------------------------------------
// 2. API SERVICE LAYER (Configured for http://127.0.0.1:8000/api)
// ----------------------------------------------------------------------------

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (typeof window !== 'undefined' && (window as any).__VITE_API_BASE_URL__) ||
  'http://127.0.0.1:8000/api';

const RENIME_ENDPOINTS = {
  health: `${API_BASE_URL}/health`,
  stats: `${API_BASE_URL}/stats`,
  anime: `${API_BASE_URL}/anime`,
  searchSemantic: `${API_BASE_URL}/search/semantic`,
  searchHybrid: `${API_BASE_URL}/search/hybrid`,
  personalizedRecs: `${API_BASE_URL}/recommendations/personalized`,
  watchlist: `${API_BASE_URL}/users/watchlist`,
  favorites: `${API_BASE_URL}/users/favorites`,
  ratings: `${API_BASE_URL}/users/ratings`,
  aiChat: `${API_BASE_URL}/ai/chat`,
  aiPersonalizedChat: `${API_BASE_URL}/ai/personalized/chat`,
  evaluation: `${API_BASE_URL}/evaluation`,
};

// ----------------------------------------------------------------------------
// 3. VERIFIED EVALUATION METRICS & SAMPLE CATALOG DATA
// ----------------------------------------------------------------------------

const VERIFIED_EVALUATION_RESULTS: EvaluationRow[] = [
  {
    model: 'Hybrid V3',
    precision10: 0.1740,
    recall10: 0.1428,
    ndcg10: 0.21566,
    hitRate10: 0.7600,
    tag: 'Production Flagship',
    highlight: true,
  },
  {
    model: 'Popularity Baseline',
    precision10: 0.1420,
    recall10: 0.1127,
    ndcg10: 0.18183,
    hitRate10: 0.6500,
    tag: 'Benchmark',
  },
  {
    model: 'Hybrid V2',
    precision10: 0.0780,
    recall10: 0.0642,
    ndcg10: 0.10466,
    hitRate10: 0.5000,
    tag: 'Prior Fusion',
  },
  {
    model: 'Collaborative Filtering',
    precision10: 0.0690,
    recall10: 0.0490,
    ndcg10: 0.07611,
    hitRate10: 0.4300,
    tag: '128-d SVD / Latent',
  },
  {
    model: 'Metadata V2',
    precision10: 0.0540,
    recall10: 0.0449,
    ndcg10: 0.06831,
    hitRate10: 0.4300,
    tag: 'Studio / Genre / Era',
  },
  {
    model: 'TF-IDF V2',
    precision10: 0.0430,
    recall10: 0.0363,
    ndcg10: 0.05160,
    hitRate10: 0.3400,
    tag: 'Lexical Synopsis',
  },
  {
    model: 'Semantic V2',
    precision10: 0.0170,
    recall10: 0.0133,
    ndcg10: 0.01877,
    hitRate10: 0.1500,
    tag: '384-d Dense Only',
  },
];

// Curated Sample Catalog (Clearly labeled as sample preview data in UI)
const SAMPLE_ANIME_CATALOG: AnimeRecord[] = [
  {
    id: 9253,
    title: 'Steins;Gate',
    originalTitle: 'シュタインズ・ゲート',
    score: 9.07,
    ratingCount: '1,428,910',
    year: 2011,
    type: 'TV',
    episodes: 24,
    duration: '24 min per ep',
    contentRating: 'PG-13',
    source: 'Visual Novel',
    studios: ['White Fox'],
    producers: ['Frontier Works', 'Media Factory', 'Movic'],
    genres: ['Drama', 'Sci-Fi', 'Suspense'],
    themes: ['Psychological', 'Time Travel'],
    synopsis:
      'Eccentric scientist Rintaro Okabe discovers a modified microwave capable of sending text messages into the past, inadvertently triggering butterfly-effect shifts across worldlines.',
    posterGradient: 'linear-gradient(155deg, #1b2838 0%, #0f172a 48%, #450a0a 100%)',
    bannerGradient: 'radial-gradient(circle at 75% 30%, rgba(239, 35, 60, 0.35), rgba(16, 24, 48, 0.92) 55%, #08080C 100%)',
    accentHue: '#EF233C',
    hasBannerArt: true,
    popularityRank: 1,
    isPopular: true,
    isTopRated: true,
    semanticTags: ['time travel', 'alternate timelines', 'sci-fi thriller', 'butterfly effect', 'mad scientist'],
    similarIds: [1535, 31043, 30276, 5114],
    modelBreakdown: { hybridV3: 34, collaborative: 28, transformer: 21, tfidf: 10, metadata: 7 },
  },
  {
    id: 1535,
    title: 'Death Note',
    originalTitle: 'デスノート',
    score: 8.62,
    ratingCount: '2,814,320',
    year: 2006,
    type: 'TV',
    episodes: 37,
    duration: '23 min per ep',
    contentRating: 'R - 17+',
    source: 'Manga',
    studios: ['Madhouse'],
    producers: ['VAP', 'Konami', 'Ashi Productions'],
    genres: ['Supernatural', 'Suspense'],
    themes: ['Psychological', 'Detective', 'Mind Games'],
    synopsis:
      'A brilliant yet disillusioned high school prodigy finds a supernatural notebook that kills anyone whose name is written inside, sparking a high-stakes intellectual duel with an enigmatic detective.',
    posterGradient: 'linear-gradient(160deg, #18181b 0%, #27090d 55%, #09090b 100%)',
    bannerGradient: 'radial-gradient(circle at 72% 28%, rgba(220, 38, 38, 0.38), rgba(24, 24, 27, 0.94) 52%, #08080C 100%)',
    accentHue: '#DC2626',
    hasBannerArt: true,
    popularityRank: 2,
    isPopular: true,
    isTopRated: true,
    semanticTags: ['genius student', 'supernatural notebook', 'psychological thriller', 'intelligent protagonist', 'detective duel'],
    similarIds: [1575, 19, 9253, 37510],
    modelBreakdown: { hybridV3: 32, collaborative: 30, transformer: 19, tfidf: 11, metadata: 8 },
  },
  {
    id: 52991,
    title: 'Frieren: Beyond Journey’s End',
    originalTitle: '葬送のフリーレン',
    score: 9.31,
    ratingCount: '642,180',
    year: 2023,
    type: 'TV',
    episodes: 28,
    duration: '24 min per ep',
    contentRating: 'PG-13',
    source: 'Manga',
    studios: ['Madhouse'],
    producers: ['Aniplex', 'Dentsu', 'Shogakukan'],
    genres: ['Adventure', 'Drama', 'Fantasy'],
    themes: ['Iyashikei', 'Mortality', 'Magic'],
    synopsis:
      'After a ten-year quest to defeat the Demon King, an almost-immortal elven mage embarks on a reflective new journey to understand human connection and the fleeting passage of time.',
    posterGradient: 'linear-gradient(155deg, #162436 0%, #1e293b 50%, #132a24 100%)',
    bannerGradient: 'radial-gradient(circle at 74% 25%, rgba(56, 189, 248, 0.28), rgba(15, 23, 42, 0.94) 55%, #08080C 100%)',
    accentHue: '#38BDF8',
    hasBannerArt: true,
    popularityRank: 3,
    isPopular: true,
    isTopRated: true,
    isLatest: true,
    semanticTags: ['emotional fantasy', 'passage of time', 'beautiful animation', 'magic journey', 'reflective'],
    similarIds: [457, 32281, 5114, 28851],
    modelBreakdown: { hybridV3: 36, collaborative: 24, transformer: 22, tfidf: 9, metadata: 9 },
  },
  {
    id: 1575,
    title: 'Code Geass: Lelouch of the Rebellion',
    originalTitle: 'コードギアス 反逆のルルーシュ',
    score: 8.70,
    ratingCount: '1,490,500',
    year: 2006,
    type: 'TV',
    episodes: 25,
    duration: '24 min per ep',
    contentRating: 'R - 17+',
    source: 'Original',
    studios: ['Sunrise'],
    producers: ['Bandai Visual', 'Mainichi Broadcasting System'],
    genres: ['Action', 'Award Winning', 'Drama', 'Sci-Fi'],
    themes: ['Mecha', 'Military', 'Strategy', 'Super Power'],
    synopsis:
      'An exiled prince gains the power of absolute obedience and assumes a masked identity to orchestrate a tactical rebellion against a global superpower.',
    posterGradient: 'linear-gradient(150deg, #2e1065 0%, #1e1b4b 50%, #3b0712 100%)',
    bannerGradient: 'radial-gradient(circle at 76% 30%, rgba(168, 85, 247, 0.30), rgba(30, 27, 75, 0.94) 55%, #08080C 100%)',
    accentHue: '#A855F7',
    hasBannerArt: true,
    popularityRank: 4,
    isPopular: true,
    isTopRated: true,
    semanticTags: ['intelligent protagonist', 'tactical mind games', 'rebellion', 'psychological strategy', 'antihero'],
    similarIds: [1535, 9253, 19, 37510],
    modelBreakdown: { hybridV3: 33, collaborative: 31, transformer: 18, tfidf: 10, metadata: 8 },
  },
  {
    id: 32281,
    title: 'Your Name.',
    originalTitle: '君の名は。',
    score: 8.84,
    ratingCount: '1,980,410',
    year: 2016,
    type: 'Movie',
    episodes: 1,
    duration: '1 hr 46 min',
    contentRating: 'PG-13',
    source: 'Original',
    studios: ['CoMix Wave Films'],
    producers: ['Toho', 'Kadokawa'],
    genres: ['Award Winning', 'Drama', 'Supernatural'],
    themes: ['Romance', 'Time Travel', 'Body Swapping'],
    synopsis:
      'Two teenagers separated by distance and time mysteriously begin swapping bodies, forging an emotional bond across rural mountains and neon-lit Tokyo.',
    posterGradient: 'linear-gradient(155deg, #1d3557 0%, #312e81 48%, #701a75 100%)',
    bannerGradient: 'radial-gradient(circle at 75% 25%, rgba(244, 114, 182, 0.32), rgba(30, 27, 75, 0.94) 55%, #08080C 100%)',
    accentHue: '#F472B6',
    hasBannerArt: true,
    popularityRank: 5,
    isPopular: true,
    isTopRated: true,
    semanticTags: ['emotional romance movie', 'beautiful animation', 'time travel', 'fate', 'body swap'],
    similarIds: [28851, 31043, 9253, 52991],
    modelBreakdown: { hybridV3: 35, collaborative: 27, transformer: 20, tfidf: 9, metadata: 9 },
  },
  {
    id: 28851,
    title: 'A Silent Voice',
    originalTitle: '聲の形',
    score: 8.93,
    ratingCount: '1,690,110',
    year: 2016,
    type: 'Movie',
    episodes: 1,
    duration: '2 hr 10 min',
    contentRating: 'PG-13',
    source: 'Manga',
    studios: ['Kyoto Animation'],
    producers: ['Pony Canyon', 'Kodansha'],
    genres: ['Award Winning', 'Drama'],
    themes: ['Romance', 'Redemption', 'School'],
    synopsis:
      'A former elementary school bully seeks redemption years later by reconnecting with the deaf classmate he once alienated, confronting guilt, forgiveness, and empathy.',
    posterGradient: 'linear-gradient(155deg, #132a3e 0%, #1e293b 55%, #3f1d2e 100%)',
    accentHue: '#FB7185',
    hasBannerArt: false, // Intentionally tests the fallback artwork treatment!
    popularityRank: 6,
    isPopular: true,
    isTopRated: true,
    semanticTags: ['emotional romance movie', 'beautiful animation', 'redemption', 'character drama', 'kyoto animation'],
    similarIds: [32281, 52991, 31043, 457],
    modelBreakdown: { hybridV3: 31, collaborative: 29, transformer: 23, tfidf: 9, metadata: 8 },
  },
  {
    id: 19,
    title: 'Monster',
    originalTitle: 'モンスター',
    score: 8.88,
    ratingCount: '448,920',
    year: 2004,
    type: 'TV',
    episodes: 74,
    duration: '24 min per ep',
    contentRating: 'R+ - Mild Nudity',
    source: 'Manga',
    studios: ['Madhouse'],
    producers: ['VAP', 'Shogakukan-Shueisha Productions'],
    genres: ['Drama', 'Mystery', 'Suspense'],
    themes: ['Adult Cast', 'Psychological', 'Crime'],
    synopsis:
      'In post-Cold War Germany, an idealistic neurosurgeon risks everything to track down a former child patient who grew into a charismatic, nihilistic serial killer.',
    posterGradient: 'linear-gradient(155deg, #1c1917 0%, #292524 50%, #3b0d11 100%)',
    bannerGradient: 'radial-gradient(circle at 75% 30%, rgba(239, 35, 60, 0.25), rgba(28, 25, 23, 0.95) 55%, #08080C 100%)',
    accentHue: '#EF233C',
    hasBannerArt: true,
    popularityRank: 8,
    isTopRated: true,
    semanticTags: ['dark psychological thriller', 'intelligent protagonist', 'mystery', 'cat and mouse', 'moral dilemma'],
    similarIds: [1535, 13601, 37510, 9253],
    modelBreakdown: { hybridV3: 30, collaborative: 26, transformer: 25, tfidf: 11, metadata: 8 },
  },
  {
    id: 31043,
    title: 'ERASED',
    originalTitle: '僕だけがいない街',
    score: 8.30,
    ratingCount: '1,392,700',
    year: 2016,
    type: 'TV',
    episodes: 12,
    duration: '23 min per ep',
    contentRating: 'R - 17+',
    source: 'Manga',
    studios: ['A-1 Pictures'],
    producers: ['Aniplex', 'Dentsu', 'Kadokawa'],
    genres: ['Mystery', 'Supernatural', 'Suspense'],
    themes: ['Psychological', 'Time Travel'],
    synopsis:
      'When an involuntary phenomenon sends a struggling manga artist eighteen years into the past, he must prevent a series of childhood kidnappings to save his mother.',
    posterGradient: 'linear-gradient(155deg, #0f172a 0%, #1e3a5f 52%, #172554 100%)',
    bannerGradient: 'radial-gradient(circle at 72% 28%, rgba(96, 165, 250, 0.30), rgba(15, 23, 42, 0.94) 55%, #08080C 100%)',
    accentHue: '#60A5FA',
    hasBannerArt: true,
    popularityRank: 7,
    isPopular: true,
    semanticTags: ['time travel', 'mystery thriller', 'alternate timelines', 'saving the past', 'suspense'],
    similarIds: [9253, 32281, 1535, 19],
    modelBreakdown: { hybridV3: 33, collaborative: 27, transformer: 22, tfidf: 10, metadata: 8 },
  },
  {
    id: 13601,
    title: 'Psycho-Pass',
    originalTitle: 'サイコパス',
    score: 8.34,
    ratingCount: '1,014,600',
    year: 2012,
    type: 'TV',
    episodes: 22,
    duration: '23 min per ep',
    contentRating: 'R - 17+',
    source: 'Original',
    studios: ['Production I.G'],
    producers: ['Dentsu', 'Fuji TV', 'Nitroplus'],
    genres: ['Action', 'Mystery', 'Sci-Fi', 'Suspense'],
    themes: ['Adult Cast', 'Detective', 'Psychological', 'Cyberpunk'],
    synopsis:
      'In a dystopian future where a biomechanical network quantifies every citizen’s criminal potential, a rookie inspector clashes with a mastermind immune to the system’s judgment.',
    posterGradient: 'linear-gradient(155deg, #090d16 0%, #111827 50%, #3b0a14 100%)',
    accentHue: '#EF233C',
    hasBannerArt: false,
    popularityRank: 9,
    isPopular: true,
    semanticTags: ['dark psychological thriller', 'cyberpunk', 'intelligent protagonist', 'dystopian sci-fi', 'detective'],
    similarIds: [19, 1535, 9253, 1575],
    modelBreakdown: { hybridV3: 32, collaborative: 25, transformer: 24, tfidf: 11, metadata: 8 },
  },
  {
    id: 5114,
    title: 'Fullmetal Alchemist: Brotherhood',
    originalTitle: '鋼の錬金術師 FULLMETAL ALCHEMIST',
    score: 9.09,
    ratingCount: '2,140,800',
    year: 2009,
    type: 'TV',
    episodes: 64,
    duration: '24 min per ep',
    contentRating: 'R - 17+',
    source: 'Manga',
    studios: ['Bones'],
    producers: ['Aniplex', 'Square Enix', 'Mainichi Broadcasting System'],
    genres: ['Action', 'Adventure', 'Drama', 'Fantasy'],
    themes: ['Military', 'Alchemy', 'Conspiracy'],
    synopsis:
      'Two alchemist brothers search for the Philosopher’s Stone to restore their bodies after a forbidden transmutation, uncovering a nationwide conspiracy.',
    posterGradient: 'linear-gradient(155deg, #271515 0%, #1c1917 50%, #451a03 100%)',
    bannerGradient: 'radial-gradient(circle at 75% 28%, rgba(245, 158, 11, 0.28), rgba(28, 25, 23, 0.94) 55%, #08080C 100%)',
    accentHue: '#F59E0B',
    hasBannerArt: true,
    popularityRank: 10,
    isPopular: true,
    isTopRated: true,
    semanticTags: ['epic adventure', 'alchemy', 'conspiracy', 'brotherhood', 'dark fantasy'],
    similarIds: [52991, 1575, 9253, 19],
    modelBreakdown: { hybridV3: 35, collaborative: 30, transformer: 17, tfidf: 9, metadata: 9 },
  },
  {
    id: 55701,
    title: 'Dandadan',
    originalTitle: 'ダンダダン',
    score: 8.64,
    ratingCount: '389,400',
    year: 2024,
    type: 'TV',
    episodes: 12,
    duration: '24 min per ep',
    contentRating: 'R - 17+',
    source: 'Manga',
    studios: ['Science SARU'],
    producers: ['Mainichi Broadcasting System', 'Shueisha'],
    genres: ['Action', 'Comedy', 'Sci-Fi', 'Supernatural'],
    themes: ['Occult', 'Aliens', 'High-Energy'],
    synopsis:
      'A ghost-believing high schooler and an occult-obsessed classmate test each other’s convictions—only to discover both spirits and extraterrestrials are very real.',
    posterGradient: 'linear-gradient(155deg, #2d112b 0%, #1e1b4b 50%, #4c0519 100%)',
    bannerGradient: 'radial-gradient(circle at 75% 28%, rgba(239, 35, 60, 0.36), rgba(30, 27, 75, 0.94) 55%, #08080C 100%)',
    accentHue: '#FF4757',
    hasBannerArt: true,
    popularityRank: 11,
    isLatest: true,
    isPopular: true,
    semanticTags: ['supernatural action', 'modern animation', 'occult', 'sci-fi comedy'],
    similarIds: [52991, 1535, 32281, 5114],
    modelBreakdown: { hybridV3: 34, collaborative: 23, transformer: 24, tfidf: 10, metadata: 9 },
  },
  {
    id: 54492,
    title: 'The Apothecary Diaries',
    originalTitle: '薬屋のひとりごと',
    score: 8.89,
    ratingCount: '492,150',
    year: 2023,
    type: 'TV',
    episodes: 24,
    duration: '24 min per ep',
    contentRating: 'PG-13',
    source: 'Light Novel',
    studios: ['OLM', 'TOHO animation STUDIO'],
    producers: ['Nippon Television Network', 'Shogakukan'],
    genres: ['Drama', 'Mystery'],
    themes: ['Historical', 'Medical', 'Detective', 'Intelligent Protagonist'],
    synopsis:
      'Kidnapped and sold into service at the imperial rear palace, a sharp-witted apothecary uses her knowledge of poisons and medicine to unravel court mysteries.',
    posterGradient: 'linear-gradient(155deg, #132a24 0%, #1e293b 52%, #3f1d2e 100%)',
    bannerGradient: 'radial-gradient(circle at 75% 28%, rgba(52, 211, 153, 0.28), rgba(19, 42, 36, 0.94) 55%, #08080C 100%)',
    accentHue: '#34D399',
    hasBannerArt: true,
    popularityRank: 12,
    isLatest: true,
    isTopRated: true,
    semanticTags: ['intelligent protagonist', 'mystery', 'historical intrigue', 'detective deduction'],
    similarIds: [19, 1535, 52991, 13601],
    modelBreakdown: { hybridV3: 33, collaborative: 26, transformer: 22, tfidf: 10, metadata: 9 },
  },
];

const GENRE_COLLECTIONS = [
  {
    name: 'Psychological',
    subtitle: 'Mind games & moral labyrinths',
    count: '1,420 titles',
    gradient: 'linear-gradient(180deg, rgba(239,35,60,0.45) 0%, rgba(16,16,23,0.95) 100%)',
  },
  {
    name: 'Sci-Fi',
    subtitle: 'Worldlines, AI & speculative futures',
    count: '2,890 titles',
    gradient: 'linear-gradient(180deg, rgba(56,189,248,0.40) 0%, rgba(16,16,23,0.95) 100%)',
  },
  {
    name: 'Mystery',
    subtitle: 'Deductive puzzles & hidden truths',
    count: '1,180 titles',
    gradient: 'linear-gradient(180deg, rgba(168,85,247,0.42) 0%, rgba(16,16,23,0.95) 100%)',
  },
  {
    name: 'Drama',
    subtitle: 'Character-driven emotional resonance',
    count: '3,640 titles',
    gradient: 'linear-gradient(180deg, rgba(244,114,182,0.40) 0%, rgba(16,16,23,0.95) 100%)',
  },
  {
    name: 'Fantasy',
    subtitle: 'Mythic worlds & quiet journeys',
    count: '4,110 titles',
    gradient: 'linear-gradient(180deg, rgba(52,211,153,0.38) 0%, rgba(16,16,23,0.95) 100%)',
  },
  {
    name: 'Suspense',
    subtitle: 'High-stakes tension & twists',
    count: '940 titles',
    gradient: 'linear-gradient(180deg, rgba(245,158,11,0.40) 0%, rgba(16,16,23,0.95) 100%)',
  },
];

const AI_SEARCH_SUGGESTIONS = [
  'A genius student discovers a supernatural notebook',
  'Anime about time travel and alternate timelines',
  'Dark psychological thrillers with intelligent protagonists',
  'Emotional romance movies with beautiful animation',
];

const CHAT_STARTERS = [
  { label: 'Similar to Death Note', query: 'Recommend five anime similar to Death Note.', mode: 'general' as const },
  { label: 'Death Note vs Steins;Gate', query: 'Compare Death Note and Steins;Gate.', mode: 'general' as const },
  { label: 'Identify from plot', query: 'Identify an anime from this description: A scientist uses a modified microwave to send messages into the past.', mode: 'general' as const },
  { label: 'Based on my favorites', query: 'Recommend anime based on my favorites.', mode: 'personalized' as const },
  { label: 'What genres do I enjoy?', query: 'What genres do I enjoy most?', mode: 'personalized' as const },
  { label: 'My highest-rated anime', query: 'Show my highest-rated anime and completed count.', mode: 'personalized' as const },
];

// ----------------------------------------------------------------------------
// 4. REUSABLE COMPONENTS
// ----------------------------------------------------------------------------

interface AnimeCardProps {
  anime: AnimeRecord;
  inWatchlist: boolean;
  isFavorite: boolean;
  userRating?: number | null;
  explanation?: string;
  onSelect: (id: number) => void;
  onToggleWatchlist: (id: number) => void;
  onToggleFavorite: (id: number) => void;
}

const AnimeCard: React.FC<AnimeCardProps> = ({
  anime,
  inWatchlist,
  isFavorite,
  userRating,
  explanation,
  onSelect,
  onToggleWatchlist,
  onToggleFavorite,
}) => {
  const { background, liveId } = useArtwork();
  return (
    <article
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(anime.id);
        }
      }}
      className="group relative flex flex-col rounded-xl bg-[#14141C] border border-[#24242E] hover:border-[#EF233C]/60 transition-colors duration-200 overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EF233C]"
    >
      {/* Poster Artwork (Typographic + Atmospheric Vector Art, zero broken external URLs) */}
      <div
        onClick={() => onSelect(anime.id)}
        style={{ background: background(anime) }}
        className="relative aspect-[3/4] w-full cursor-pointer overflow-hidden p-4 flex flex-col justify-between"
      >
        {/* Subtle geometric orbital motif */}
        <div
          aria-hidden="true"
          style={{ borderColor: `${anime.accentHue}33` }}
          className="absolute -right-8 -top-8 h-36 w-36 rounded-full border transition-transform duration-300 group-hover:scale-110"
        />
        <div
          aria-hidden="true"
          style={{ background: `radial-gradient(circle at 80% 20%, ${anime.accentHue}40, transparent 65%)` }}
          className={`absolute inset-0 transition-opacity duration-300 ${liveId(anime.id) !== undefined ? "opacity-0" : "opacity-80 group-hover:opacity-100"}`}
        />

        {/* Top badges */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-md bg-[#08080C]/80 backdrop-blur-md px-2 py-1 text-xs font-semibold text-[#F5F5F7] border border-white/10 tabular-nums">
            <Star className="h-3 w-3 text-[#EF233C] fill-[#EF233C]" />
            {anime.score.toFixed(2)}
          </span>
          <button
            type="button"
            aria-label={isFavorite ? `Remove ${anime.title} from favorites` : `Add ${anime.title} to favorites`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(anime.id);
            }}
            className={`p-2 rounded-lg backdrop-blur-md border transition-colors ${
              isFavorite
                ? 'bg-[#EF233C]/25 border-[#EF233C] text-[#FF4757]'
                : 'bg-[#08080C]/70 border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${isFavorite ? 'fill-[#EF233C] text-[#EF233C]' : ''}`} />
          </button>
        </div>

        {/* Center Japanese Kanji/Kana Watermark */}
        <div className={`relative z-10 my-auto select-none ${liveId(anime.id) !== undefined ? "opacity-0" : ""}`}>
          <p className="text-[11px] uppercase tracking-[0.2em] text-white/50 font-medium mb-1">
            {anime.studios[0]}
          </p>
          <p className="text-lg font-bold leading-snug text-white/90 line-clamp-2 drop-shadow">
            {anime.originalTitle}
          </p>
        </div>

        {/* Bottom gradient + Quick Watchlist Action */}
        <div className="relative z-10 pt-4 bg-gradient-to-t from-[#08080C] via-[#08080C]/80 to-transparent -mx-4 -mb-4 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#A1A1AA] tabular-nums">
              {anime.year} · {anime.type} · {anime.episodes} ep
            </span>
            <button
              type="button"
              aria-label={inWatchlist ? 'In watchlist' : 'Add to watchlist'}
              onClick={(e) => {
                e.stopPropagation();
                onToggleWatchlist(anime.id);
              }}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                inWatchlist
                  ? 'bg-[#22C55E]/20 text-[#22C55E] border border-[#22C55E]/40'
                  : 'bg-[#14141C]/90 text-[#F5F5F7] border border-[#24242E] hover:border-[#EF233C] hover:bg-[#EF233C]'
              }`}
            >
              {inWatchlist ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{inWatchlist ? 'Saved' : 'List'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Card Metadata Body */}
      <div onClick={() => onSelect(anime.id)} className="flex-1 p-3.5 cursor-pointer flex flex-col justify-between gap-2">
        <div>
          <h3 className="font-semibold text-sm text-[#F5F5F7] group-hover:text-[#FF4757] transition-colors line-clamp-1">
            {anime.title}
          </h3>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {anime.genres.slice(0, 2).map((g) => (
              <span
                key={g}
                className="text-[11px] px-2 py-0.5 rounded bg-[#101017] text-[#A1A1AA] border border-[#24242E]"
              >
                {g}
              </span>
            ))}
            {userRating !== undefined && userRating !== null && (
              <span className="text-[11px] px-2 py-0.5 rounded bg-[#EF233C]/15 text-[#FF4757] border border-[#EF233C]/30 tabular-nums font-medium">
                You: {userRating}/10
              </span>
            )}
          </div>
        </div>

        {explanation && (
          <div className="mt-1 rounded-lg bg-[#101017] border border-[#24242E] px-2.5 py-1.5 text-[11px] text-[#A1A1AA] flex items-start gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-[#EF233C] shrink-0 mt-0.5" />
            <span className="line-clamp-2">{explanation}</span>
          </div>
        )}
      </div>
    </article>
  );
};

// ----------------------------------------------------------------------------
// 5. MAIN APPLICATION SHELL & ALL 10 ROUTES
// ----------------------------------------------------------------------------

export default function App() {
  return <ArtworkProvider><ApplicationShell /></ArtworkProvider>;
}

function ApplicationShell() {
  const { background, liveId } = useArtwork();
  // Navigation & Route State
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname.replace(/\/+$/, '') || '/';
  const liveAnimeMatch = /^\/anime\/(\d+)$/.exec(pathname);
  const animeMatch = /^\/preview\/anime\/(\d+)$/.exec(pathname);
  const selectedAnimeId = animeMatch ? Number(animeMatch[1]) : 9253;
  const knownPages = ['home', 'explore', 'for-you', 'library', 'ai', 'intelligence', 'profile', 'login', 'about'];
  const activeRoute: PageRoute | 'not-found' | 'live-details' = liveAnimeMatch ? 'live-details' : animeMatch
    ? (SAMPLE_ANIME_CATALOG.some(a => a.id === selectedAnimeId) ? 'details' : 'not-found')
    : pathname === '/register' ? 'login'
    : knownPages.includes(pathname.slice(1)) ? pathname.slice(1) as PageRoute : 'not-found';
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname]);
  const [isScrolled, setIsScrolled] = useState<boolean>(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState<boolean>(false);
  const [globalSearchText, setGlobalSearchText] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Live authentication; library remains a local preview until synchronization.
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<{
    username: string;
    email: string;
    memberSince: string;
    role: 'user' | 'admin';
  }>({username: '', email: '', memberSince: '', role: 'user'});
  const [library, setLibrary] = useState<Record<number, LibraryEntry>>({});
  const [sessionError, setSessionError] = useState('');
  const [token, setToken] = useState(() => sessionStorage.getItem('renime_access_token') || '');
  const logout = () => {
    sessionStorage.removeItem('renime_access_token'); localStorage.removeItem('renime_access_token'); localStorage.removeItem('renime_user'); setToken(''); setIsAuthenticated(false);
    setUserProfile({username:'',email:'',memberSince:'',role:'user'}); setLibrary({}); setAiMode('general');
    chatRequest.current?.abort(); chatRequest.current=null; setIsAiThinking(false); setChatMessages([]); setAuthPassword(''); setAuthReady(true);
  };
  useEffect(() => {
    let active = true;
    if (!token) { setAuthReady(true); return; }
    setAuthReady(false); setSessionError('');
    fetch(`${API_BASE_URL}/users/me`, {headers:{Authorization:`Bearer ${token}`}})
      .then(async r => {
        if (r.status === 401 || r.status === 403) { if(active) logout(); return; }
        if (!r.ok) throw new Error('Unable to verify session. Refresh to retry.');
        const u = await r.json();
        if(active) { setUserProfile({username:u.username,email:u.email,memberSince:u.created_at?.slice(0,10) || 'Not available',role:u.role === 'admin' ? 'admin' : 'user'}); setIsAuthenticated(true); }
      }).catch(() => {if(active) {setIsAuthenticated(false);setSessionError('Unable to verify session. Refresh to retry.');}})
      .finally(() => {if(active) setAuthReady(true);});
    return () => {active=false;};
  }, [token]);
  useEffect(() => {
    if (!token) return;
    try {
      const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
      const timer = window.setTimeout(logout, Math.max(0, payload.exp*1000-Date.now()));
      return () => window.clearTimeout(timer);
    } catch { logout(); }
  }, [token]);
  const liveLibrary = useLiveLibrary(token, isAuthenticated, logout);
  useEffect(() => {
    const next: Record<number, LibraryEntry> = {};
    const labels: Record<string, WatchStatus> = {watching:'Watching',completed:'Completed',plan_to_watch:'Plan to Watch',on_hold:'On Hold',dropped:'Dropped'};
    for (const a of SAMPLE_ANIME_CATALOG) {
      const id = liveId(a.id); const e = id === undefined ? undefined : liveLibrary.entries[id];
      if (e) next[a.id] = {animeId:a.id,status:labels[e.watch_status || ''] || 'Plan to Watch',userRating:e.rating,isFavorite:e.is_favorite,updatedAt:e.updated_at.slice(0,10)};
    }
    setLibrary(next);
  }, [liveLibrary.entries, SAMPLE_ANIME_CATALOG.map(a => liveId(a.id)).join(",")]);
  const protectedPage = ['/for-you','/library','/profile'].includes(pathname);
  useEffect(() => {
    if(authReady && !isAuthenticated && protectedPage && !sessionError) navigate('/login',{replace:true,state:{from:pathname}});
  }, [authReady,isAuthenticated,protectedPage,pathname,sessionError,navigate]);

  // Homepage Hero Carousel State
  const fallbackSlides = useMemo(() => [
    {
      ...SAMPLE_ANIME_CATALOG.find(a => a.id === 1535)!,
      id: 6756,
      image: 'death-note.jpg',
      scoreSource: 'MAL',
    },
    {
      ...SAMPLE_ANIME_CATALOG.find(a => a.id === 28851)!,
      id: 18254,
      score: 8.94,
      image: 'silent-voice.jpg',
      scoreSource: 'MAL',
    },
    {
      id: 11827,
      title: 'Hajime no Ippo',
      originalTitle: 'Fighting Spirit',
      score: 8.76,
      scoreSource: 'MAL',
      year: 2000,
      type: 'TV',
      episodes: 75,
      studios: ['Madhouse'],
      genres: ['Sports', 'Action', 'Drama'],
      themes: ['Boxing', 'Determination'],
      synopsis: 'A timid high school student discovers boxing and embarks on a journey of discipline, courage, friendship and self-discovery as he strives to become a professional boxer.',
      image: 'hajime-no-ippo.jpg',
    },
    {
      id: 15796,
      title: 'Jujutsu Kaisen 0',
      originalTitle: 'Jujutsu Kaisen 0 Movie',
      score: 8.48,
      scoreSource: 'MAL',
      year: 2021,
      type: 'Movie',
      episodes: 1,
      studios: ['MAPPA'],
      genres: ['Action', 'Fantasy', 'Supernatural'],
      themes: ['Curses', 'Dark Fantasy'],
      synopsis: 'Haunted by a powerful curse connected to his childhood friend, Yuta Okkotsu enters Jujutsu High to learn how to control his extraordinary powers.',
      image: 'jujutsu-kaisen-0.jpg',
    },
    {
      id: null,
      title: 'Vagabond',
      originalTitle: 'バガボンド',
      score: null,
      scoreSource: null,
      year: 1998,
      type: 'Manga',
      episodes: 0,
      studios: ['Takehiko Inoue'],
      genres: ['Action', 'Adventure', 'Drama'],
      themes: ['Samurai', 'Philosophy'],
      synopsis: 'Follow Miyamoto Musashi on an extraordinary journey through feudal Japan as he searches for the true meaning of strength, mastery and life itself.',
      image: 'vagabond.jpg',
    },
    {
      id: 33138,
      title: 'Spider-Man: Across the Spider-Verse',
      originalTitle: 'Spider-Man: Across the Spider-Verse',
      score: 8.343,
      scoreSource: 'TMDB',
      year: 2023,
      type: 'Movie',
      episodes: 1,
      studios: ['Sony Pictures Animation'],
      genres: ['Action', 'Adventure', 'Sci-Fi'],
      themes: ['Superheroes', 'Multiverse'],
      synopsis: 'Miles Morales journeys across the multiverse, encountering a team of Spider-People and facing a choice about what it means to be a hero.',
      image: 'spider-verse.jpg',
    },
    {
      id: 25735,
      title: 'One Piece',
      originalTitle: 'ONE PIECE',
      score: 8.69,
      scoreSource: 'MAL',
      year: 1999,
      type: 'TV',
      episodes: 1168,
      studios: ['Toei Animation'],
      genres: ['Action', 'Adventure', 'Fantasy'],
      themes: ['Pirates', 'Friendship'],
      synopsis: 'Monkey D. Luffy and the Straw Hat Pirates embark on a legendary adventure across the seas in search of the mysterious treasure known as the One Piece.',
      image: 'one-piece.jpg',
    },
  ], []);
  const fallbackHeroSlides = useMemo<SpotlightHero[]>(
    () => fallbackSlides.map((slide) => ({
      id: slide.id,
      animeId: slide.id,
      title: slide.title,
      originalTitle: slide.originalTitle,
      score: slide.score,
      scoreSource: slide.scoreSource,
      year: slide.year,
      contentType: slide.type === 'Manga'
        ? 'manga'
        : slide.type === 'Movie' ? 'movie' : 'anime',
      episodes: slide.episodes,
      studios: slide.studios,
      genres: slide.genres,
      themes: slide.themes,
      synopsis: slide.synopsis,
      imageUrl: getSpotlightImage(slide.image),
      externalUrl: slide.id === null ? 'https://www.viz.com/vagabond' : null,
      customMetadata: {},
    })),
    [fallbackSlides],
  );
  const [spotlightItems, setSpotlightItems] = useState<SpotlightItem[]>([]);
  const [spotlightState, setSpotlightState] =
    useState<'loading' | 'ready' | 'error'>('loading');
  const [spotlightError, setSpotlightError] = useState('');
  const [spotlightRetry, setSpotlightRetry] = useState(0);
  const [spotlightIntervalMs, setSpotlightIntervalMs] = useState(7000);
  const [spotlightSettingsError, setSpotlightSettingsError] = useState('');
  const [heroIndex, setHeroIndex] = useState<number>(0);
  const heroSlides = useMemo(
    () => spotlightState === 'error'
      ? fallbackHeroSlides
      : spotlightItems.map(toSpotlightHero),
    [fallbackHeroSlides, spotlightItems, spotlightState],
  );

  useEffect(() => {
    let active = true;
    setSpotlightState('loading');
    setSpotlightError('');
    cmsService.getPublicSpotlight().then((response) => {
      if (!active) return;
      setSpotlightItems(response.items);
      setSpotlightState('ready');
    }).catch((error: unknown) => {
      if (!active) return;
      setSpotlightError(getErrorMessage(error));
      setSpotlightState('error');
    });

    return () => {
      active = false;
    };
  }, [spotlightRetry]);

  useEffect(() => {
    let active = true;
    cmsService.getPublicSiteSettings().then((settings: SiteSettings) => {
      const interval = settings.spotlight_interval_ms;
      if (active) setSpotlightSettingsError('');
      if (
        active
        && typeof interval === 'number'
        && interval >= 3000
        && interval <= 30000
      ) {
        setSpotlightIntervalMs(interval);
      }
    }).catch((error: unknown) => {
      if (active) {
        setSpotlightIntervalMs(7000);
        setSpotlightSettingsError(getErrorMessage(error));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setHeroIndex((current) =>
      heroSlides.length === 0 ? 0 : Math.min(current, heroSlides.length - 1),
    );
  }, [heroSlides.length]);

  useEffect(() => {
    if (heroSlides.length === 0) return;
    const currentIndex = Math.min(heroIndex, heroSlides.length - 1);
    const nextIndex = (currentIndex + 1) % heroSlides.length;
    const currentSlide = heroSlides[currentIndex];
    const nextSlide = heroSlides[nextIndex];
    const currentImage = new Image();
    currentImage.src = currentSlide.imageUrl;
    const nextImage = new Image();
    nextImage.src = nextSlide.imageUrl;
  }, [heroIndex, heroSlides]);
  const [heroSearchQuery, setHeroSearchQuery] = useState<string>('');

  // Reference-Inspired Interactive Showcase States
  const [vsLeftId, setVsLeftId] = useState<number>(1535); // Death Note
  const [vsRightId, setVsRightId] = useState<number>(9253); // Steins;Gate
  const [spineFocusId, setSpineFocusId] = useState<number>(9253); // Archival Shelf Centerpiece
  const [spineEra, setSpineEra] = useState<'ALL' | '2000s' | '2010s' | '2020s'>('ALL');
  const [orbitalIndex, setOrbitalIndex] = useState<number>(2);

  // Explore Page State
  const [exploreMode, setExploreMode] = useState<'catalog' | 'ai'>('ai');
  const [catalogQuery, setCatalogQuery] = useState<string>('');
  const [aiQuery, setAiQuery] = useState<string>('Dark psychological thrillers with intelligent protagonists');
  const [searchDepth, setSearchDepth] = useState<SearchDepth>('deep');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [selectedType, setSelectedType] = useState<string>('All');
  const [selectedYear, setSelectedYear] = useState<string>('All');
  const [minRating, setMinRating] = useState<number>(0);
  const [sortBy, setSortBy] = useState<'popularity' | 'rating' | 'newest' | 'title'>('popularity');
  const [isExploreLoading, setIsExploreLoading] = useState<boolean>(false);

  // Details Page Explainability Toggle
  const [expandedExplainId, setExpandedExplainId] = useState<number | null>(1535);

  // For You Page Cold-Start Simulator Toggle

  // Library Page State

  // RENIME AI Chat State
  const [aiMode, setAiMode] = useState<'general' | 'personalized'>('general');
  const [spoilerFree, setSpoilerFree] = useState<boolean>(true);
  const [chatInput, setChatInput] = useState<string>('');
  const [isAiThinking, setIsAiThinking] = useState<boolean>(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const chatRequest = useRef<AbortController | null>(null);
  const [ragOnline,setRagOnline] = useState<boolean|null>(null);
  useEffect(()=>{if(activeRoute!=='ai')return;const c=new AbortController();setRagOnline(null);fetch(`${API_BASE_URL}/ai/status`,{signal:c.signal}).then(async r=>{if(!r.ok)throw Error();return r.json();}).then(d=>setRagOnline(d.rag_loaded===true)).catch(()=>{if(!c.signal.aborted)setRagOnline(false);});return()=>c.abort();},[activeRoute]);
  useEffect(()=>()=>chatRequest.current?.abort(),[]);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  // Login/Register Form State
  const authTab = pathname === '/register' ? 'register' : 'login';
  const setAuthTab = (tab: 'login' | 'register') => navigate('/' + tab);
  const [authEmail, setAuthEmail] = useState<string>('');
  const [authUsername, setAuthUsername] = useState<string>('');
  const [authPassword, setAuthPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(false);

  // Scroll listener for transparent-to-solid navbar
  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Auto-advance hero carousel
  useEffect(() => {
    if (activeRoute !== 'home' || heroSlides.length < 2) return;
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroSlides.length);
    }, spotlightIntervalMs);
    return () => clearInterval(timer);
  }, [activeRoute, heroSlides.length, spotlightIntervalMs]);

  // Toast helper
  const notify = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3000);
  };

  // Navigate helper
  const navigateTo = (route: PageRoute, animeId?: number) => {
    if (route === 'details') {
      if (animeId !== undefined) {
        const id = liveId(animeId);
        navigate(id === undefined ? `/preview/anime/${animeId}` : `/anime/${id}`);
      }
      return;
    }
    navigate(`/${route}`);
  };

  const resolveLibraryId = (id:number) => {if(!isAuthenticated){navigate('/login');return undefined;}const resolved=liveId(id);if(resolved===undefined)notify('This preview title is not mapped to the live catalog. Search for it first.');return resolved;};
  const toggleWatchlist = (id:number) => {const n=resolveLibraryId(id);if(n!==undefined)void liveLibrary.mutate(n,'watchlist',liveLibrary.entries[n]?.watch_status?null:'plan_to_watch');};
  const toggleFavorite = (id:number) => {const n=resolveLibraryId(id);if(n!==undefined)void liveLibrary.mutate(n,'favorites',!liveLibrary.entries[n]?.is_favorite);};
  const updateWatchStatus = (id:number,status:WatchStatus) => {const n=resolveLibraryId(id);if(n!==undefined)void liveLibrary.mutate(n,'watchlist',status.toLowerCase().replaceAll(' ','_'));};
  const updateUserRating = (id:number,rating:number) => {const n=resolveLibraryId(id);if(n!==undefined)void liveLibrary.mutate(n,'ratings',rating);};
  // Derived User Statistics (Strictly grounded in actual library state)
  const userStats = useMemo(() => {
    const entries = Object.values(library);
    const completed = entries.filter((e) => e.status === 'Completed');
    const watching = entries.filter((e) => e.status === 'Watching');
    const favorites = entries.filter((e) => e.isFavorite);
    const rated = entries.filter((e) => e.userRating !== null);
    const avgRating =
      rated.length > 0
        ? (rated.reduce((acc, e) => acc + (e.userRating || 0), 0) / rated.length).toFixed(2)
        : '—';

    // Genre affinity from library entries
    const genreCounts: Record<string, number> = {};
    entries.forEach((entry) => {
      const anime = SAMPLE_ANIME_CATALOG.find((a) => a.id === entry.animeId);
      anime?.genres.forEach((g) => {
        genreCounts[g] = (genreCounts[g] || 0) + (entry.isFavorite ? 2 : 1);
      });
    });
    const sortedGenres = Object.entries(genreCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const highestRated = [...rated]
      .sort((a, b) => (b.userRating || 0) - (a.userRating || 0))
      .slice(0, 4)
      .map((e) => ({
        entry: e,
        anime: SAMPLE_ANIME_CATALOG.find((a) => a.id === e.animeId)!,
      }))
      .filter((x) => Boolean(x.anime));

    return {
      total: entries.length,
      completedCount: completed.length,
      watchingCount: watching.length,
      favoritesCount: favorites.length,
      ratedCount: rated.length,
      avgRating,
      sortedGenres,
      highestRated,
    };
  }, [library]);

  // Live Explore: submit AI queries explicitly; debounce catalog filters.
  const [submittedQuery, setSubmittedQuery] = useState(aiQuery);
  const [searchRevision, setSearchRevision] = useState(0);
  const [catalogPage, setCatalogPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalMatches, setTotalMatches] = useState(0);
  const [exploreResults, setExploreResults] = useState<ExploreAnime[]>([]);
  const [exploreError, setExploreError] = useState('');
  const [exploreLatency, setExploreLatency] = useState<number | null>(null);
  useEffect(() => { setCatalogPage(1); }, [catalogQuery, selectedGenre, selectedType, selectedYear, minRating, sortBy, exploreMode]);
  useEffect(() => {
    if (activeRoute !== 'explore') return;
    let active = true;
    setIsExploreLoading(true); setExploreError(''); setExploreResults([]); setExploreLatency(null); setTotalMatches(0); setTotalPages(0);
    const filters = {
      ...(selectedGenre !== 'All' ? {genre: selectedGenre.toLowerCase()} : {}),
      ...(selectedYear !== 'All' ? {year: Number(selectedYear)} : {}),
      ...(minRating > 0 ? {min_score: minRating} : {}),
    };
    const type = selectedType === 'All' ? undefined : selectedType.toUpperCase();
    const timer = window.setTimeout(async () => {
      try {
        if (exploreMode === 'ai') {
          if (submittedQuery.trim().length < 3 || submittedQuery.length > 500) throw new Error('Enter a query between 3 and 500 characters.');
          const data = await searchAPI.hybrid(submittedQuery.trim(), searchDepth, {...filters, ...(type ? {anime_type: type} : {})});
          if (active) {setExploreResults(data.results); setTotalMatches(data.count); setExploreLatency(data.latency_ms);}
        } else {
          const sort = {popularity:'popular',rating:'top_rated',newest:'newest',title:'title'}[sortBy];
          const data = await animeAPI.browse({...filters, ...(type ? {anime_type: type} : {}), search: catalogQuery.trim() || undefined, sort, page: catalogPage, limit: 24});
          if (active) {setExploreResults(data.items); setTotalMatches(data.total); setTotalPages(data.total_pages);}
        }
      } catch (error) { if (active) setExploreError(error instanceof Error ? error.message : 'Request failed.'); }
      finally { if (active) setIsExploreLoading(false); }
    }, exploreMode === 'catalog' ? 300 : 0);
    return () => {active = false; window.clearTimeout(timer);};
  }, [activeRoute, exploreMode, submittedQuery, searchRevision, searchDepth, catalogQuery, selectedGenre, selectedType, selectedYear, minRating, sortBy, catalogPage]);
  const triggerExploreSearch = (newQuery?: string, newDepth?: SearchDepth) => {
    const query = newQuery ?? aiQuery;
    if (newQuery !== undefined) setAiQuery(newQuery);
    if (newDepth !== undefined) setSearchDepth(newDepth);
    setSubmittedQuery(query); setSearchRevision(v => v + 1);
  };

  // RENIME AI Conversational RAG Handler
  const handleSendChat = async (promptOverride?: string, modeOverride?: 'general'|'personalized') => {
    const mode=modeOverride??aiMode;
    if(mode==='personalized'&&!isAuthenticated){navigate('/login');return;}
    const raw=(promptOverride??chatInput).trim();if(!raw||chatRequest.current)return;
    if(raw.length>500){setChatInput(raw.slice(0,500));return;}
    const controller=new AbortController();chatRequest.current=controller;
    const stamp=()=>new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
    setChatMessages(prev=>[...prev,{id:`u-${Date.now()}`,role:'user',content:raw,timestamp:stamp()}]);setChatInput('');setIsAiThinking(true);
    const timer=window.setTimeout(()=>controller.abort('timeout'),90000);
    try{
      const r=await fetch(`${API_BASE_URL}/ai/${mode==='personalized'?'personalized/chat':'chat'}`,{method:'POST',headers:{'Content-Type':'application/json',...(mode==='personalized'?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify({question:raw,spoiler_free:spoilerFree}),signal:controller.signal});
      if(chatRequest.current!==controller)return;
      if(r.status===401&&mode==='personalized'){logout();navigate('/login');return;}
      if(!r.ok)throw Error(`AI request failed (${r.status}). Please try again.`);
      const d=await r.json();if(typeof d.answer!=='string')throw Error('Invalid AI response.');
      const cited=new Set(Array.from(d.answer.matchAll(/\bS\d+\b/g),(m:RegExpMatchArray)=>m[0]));
      const all=Array.isArray(d.sources)?d.sources:[];const recs=Array.isArray(d.recommendations)?d.recommendations:[];
      const cards=[...recs,...all.filter((x:any)=>cited.has(x.source_id))].filter((x:any)=>Number.isInteger(x.anime_id??x.id)&&typeof x.title==='string').map((x:any)=>({...x,anime_id:x.anime_id??x.id}));
      const unique=cards.filter((x:any,i:number)=>cards.findIndex((y:any)=>y.anime_id===x.anime_id)===i);
      if(chatRequest.current===controller)setChatMessages(prev=>[...prev,{id:`a-${Date.now()}`,role:'assistant',content:d.answer,timestamp:stamp(),mode,spoilerFree,latencyMs:typeof d.latency_ms==='number'?d.latency_ms:undefined,citations:[d.status,d.intent].filter(x=>typeof x==='string'),liveSources:unique}]);
    }catch(e){if(chatRequest.current===controller)setChatMessages(prev=>[...prev,{id:`e-${Date.now()}`,role:'assistant',content:controller.signal.aborted?'Request timed out. Please try again.':e instanceof Error?e.message:'Unable to reach RENIME AI.',timestamp:stamp()}]);}
    finally{window.clearTimeout(timer);if(chatRequest.current===controller){chatRequest.current=null;setIsAiThinking(false);}}
  };

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isAiThinking]);

  const renderFormattedMarkdown = (text:string) => <div className="text-sm leading-relaxed space-y-2 overflow-x-auto [&_table]:w-full [&_td]:p-2 [&_th]:p-2 [&_td]:border [&_th]:border [&_ol]:list-decimal [&_ul]:list-disc [&_li]:ml-5"><ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml>{text}</ReactMarkdown></div>;

  const navItems: { id: PageRoute; label: string; icon: React.ReactNode; mobilePrimary?: boolean }[] = [
    { id: 'home', label: 'Home', icon: <Sparkles className="h-4 w-4" />, mobilePrimary: true },
    { id: 'explore', label: 'Explore', icon: <Compass className="h-4 w-4" />, mobilePrimary: true },
    { id: 'for-you', label: 'For You', icon: <Brain className="h-4 w-4" />, mobilePrimary: true },
    { id: 'library', label: 'My Library', icon: <BookMarked className="h-4 w-4" />, mobilePrimary: true },
    { id: 'ai', label: 'RENIME AI', icon: <MessageSquare className="h-4 w-4" />, mobilePrimary: true },
    { id: 'intelligence', label: 'AI Intelligence', icon: <Cpu className="h-4 w-4" /> },
    { id: 'profile', label: 'Profile', icon: <User className="h-4 w-4" /> },
  ];

  const currentHero = heroSlides[Math.min(heroIndex, Math.max(0, heroSlides.length - 1))];
  const currentHeroAnimeId = currentHero?.contentType === 'manga'
    ? null
    : currentHero?.animeId ?? null;
  const currentHeroWatchStatus = currentHeroAnimeId === null
    ? null
    : liveLibrary.entries[currentHeroAnimeId]?.watch_status;
  const currentHeroWatchLabel = currentHeroWatchStatus?.replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
  const selectedAnime = SAMPLE_ANIME_CATALOG.find((a) => a.id === selectedAnimeId) || SAMPLE_ANIME_CATALOG[0];

  if (protectedPage && (!authReady || !isAuthenticated)) return <div className="min-h-screen bg-[#08080C] text-white flex items-center justify-center">{sessionError || 'Verifying session...'}</div>;
  return (
    <div className="min-h-screen bg-[#08080C] text-[#F5F5F7] font-sans antialiased selection:bg-[#EF233C] selection:text-white pb-20 md:pb-0">
      {/* =====================================================================
          GLOBAL NAVIGATION BAR (Transparent on hero -> Solid glass on scroll)
         ===================================================================== */}
      <header
        className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${
          isScrolled || activeRoute !== 'home'
            ? 'bg-[#08080C]/92 backdrop-blur-xl border-b border-[#24242E]'
            : 'bg-gradient-to-b from-[#08080C]/90 via-[#08080C]/45 to-transparent'
        }`}
      >
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 xl:gap-4">
          {/* Brand Logo */}
          <div className="flex items-center gap-2 xl:gap-5 min-w-0">
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-left group focus:outline-none"
            >
              <div className="h-8 w-8 rounded-lg bg-[#EF233C] flex items-center justify-center font-black text-white tracking-tighter text-base shadow-lg shadow-[#EF233C]/25">
                R
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold tracking-tight text-lg text-[#F5F5F7]">RENIME</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#EF233C]/15 text-[#FF4757] border border-[#EF233C]/30">
                    2.0
                  </span>
                </div>
              </div>
            </button>

            {/* Desktop Primary Navigation */}
            <nav aria-label="Primary Navigation" className="hidden lg:flex min-w-0 overflow-x-auto items-center gap-0.5 xl:gap-1">
              {navItems.map((item) => {
                const active = activeRoute === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`relative shrink-0 whitespace-nowrap px-2 xl:px-3 py-2 rounded-lg text-xs xl:text-sm font-medium transition-colors flex items-center gap-1.5 ${
                      active
                        ? 'text-[#F5F5F7] bg-[#14141C]'
                        : 'text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-white/[0.04]'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                    {active && (
                      <span className="absolute bottom-0 left-3 right-3 h-0.5 bg-[#EF233C] rounded-full" />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right Utility Actions */}
          <div className="flex shrink-0 items-center gap-1.5 xl:gap-2.5 whitespace-nowrap">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setGlobalSearchOpen(true)}
              aria-label="Global quick search"
              title="Search 41,537 titles"
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#14141C]/90 hover:bg-[#1C1C26] border border-[#24242E] text-xs text-[#A1A1AA] hover:text-[#F5F5F7] transition-colors"
            >
              <Search className="h-3.5 w-3.5 text-[#EF233C]" />
              <span className="hidden 2xl:inline">Search 41,537 titles...</span>
            </button>

            {/* About Link (Desktop) */}
            <button
              type="button"
              onClick={() => navigateTo('about')}
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                activeRoute === 'about'
                  ? 'bg-[#14141C] border-[#EF233C]/50 text-[#F5F5F7]'
                  : 'border-transparent text-[#A1A1AA] hover:text-[#F5F5F7]'
              }`}
            >
              <Info className="h-3.5 w-3.5" />
              <span>About</span>
            </button>

            {isAuthenticated && userProfile.role === 'admin' && (
             <button
               type="button"
               onClick={() => navigate('/admin')}
               className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#FF7B86] border border-[#EF233C]/30 hover:bg-[#EF233C]/10"
             >
               <Shield className="h-3.5 w-3.5" />
               <span>Admin</span>
             </button>
            )}

            {/* Auth / Profile Pill */}
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => navigateTo('profile')}
                className="inline-flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-[#14141C] hover:bg-[#1C1C26] border border-[#24242E] text-xs font-medium text-[#F5F5F7] transition-colors"
              >
                <span className="h-6 w-6 rounded-full bg-gradient-to-br from-[#EF233C] to-[#7F1D1D] flex items-center justify-center text-[11px] font-bold uppercase">
                  {userProfile.username.slice(0, 2)}
                </span>
                <span className="hidden sm:inline max-w-[100px] truncate">{userProfile.username}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigateTo('login')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EF233C] hover:bg-[#FF4757] text-xs font-semibold text-white transition-colors"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Global Quick Search Modal */}
      {globalSearchOpen && (
        <div
          onClick={() => setGlobalSearchOpen(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-20 px-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl bg-[#101017] border border-[#24242E] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#24242E]">
              <Search className="h-4 w-4 text-[#EF233C]" />
              <input
                autoFocus
                value={globalSearchText}
                onChange={(e) => setGlobalSearchText(e.target.value)}
                placeholder="Type an anime title or natural language vibe..."
                className="flex-1 bg-transparent text-sm text-[#F5F5F7] placeholder-[#A1A1AA] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setGlobalSearchOpen(false)}
                className="p-1 text-[#A1A1AA] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-3 max-h-80 overflow-y-auto space-y-1">
              <LiveTitleResults query={globalSearchText} onSelect={(id) => { setGlobalSearchOpen(false); navigate(`/anime/${id}`); }} />
              {globalSearchText.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setGlobalSearchOpen(false);
                    setExploreMode('ai');
                    triggerExploreSearch(globalSearchText, 'balanced');
                    navigateTo('explore');
                  }}
                  className="w-full mt-2 flex items-center justify-between p-3 rounded-xl bg-[#EF233C]/15 border border-[#EF233C]/35 text-xs font-medium text-[#F5F5F7]"
                >
                  <span className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#EF233C]" />
                    Run AI Semantic & Hybrid Search for "{globalSearchText}"
                  </span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 flex items-center gap-2 rounded-xl bg-[#14141C] border border-[#EF233C]/50 px-4 py-3 text-xs font-medium text-[#F5F5F7] shadow-2xl">
          <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* =====================================================================
          MAIN VIEWPORT ROUTER
         ===================================================================== */}
      <main>
        {/* ===================================================================
            PAGE 1 — CINEMATIC HOMEPAGE
           =================================================================== */}
        {activeRoute === 'not-found' && (
          <section className="min-h-[65vh] flex flex-col items-center justify-center gap-5 px-6 pt-28 text-center">
            <h1 className="text-5xl font-black text-[#EF233C]">404</h1>
            <p className="text-xl">{animeMatch ? 'Anime not found in the preview catalog.' : 'Page not found.'}</p>
            <button className="bg-[#EF233C] rounded-xl px-6 py-3 font-bold" onClick={() => navigateTo('explore')}>Explore anime</button>
          </section>
        )}
        {activeRoute === 'home' && (
          <div>
            {spotlightState === 'loading' && (
              <div
                className="min-h-[65vh] animate-pulse bg-gradient-to-br from-[#14141C] via-[#08080C] to-[#1B1015]"
                role="status"
                aria-label="Loading Spotlight"
              />
            )}
            {spotlightState === 'error' && (
              <div className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:px-8">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-4 py-3 text-xs text-[#FDE68A]">
                  <span>Showing saved Spotlight content. {spotlightError}</span>
                  <button
                    type="button"
                    className="font-semibold underline underline-offset-2"
                    onClick={() => setSpotlightRetry((value) => value + 1)}
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}
            {spotlightSettingsError && (
              <p className="mx-auto max-w-7xl px-4 pt-3 text-xs text-[#FDE68A]" role="status">
                Carousel settings unavailable; using the default interval. {spotlightSettingsError}
              </p>
            )}
            {/* Full-Bleed Cinematic Hero Carousel */}
            {currentHero && (
            <section className="relative min-h-[82vh] flex items-end pt-24 pb-14 overflow-hidden">
              {/* Atmospheric Dynamic Backdrop */}
              <div
                style={{
                  backgroundImage: `url("${currentHero.imageUrl}")`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  backgroundRepeat: 'no-repeat',
                }}
                className="absolute inset-0 transition-all duration-700"
              />
              {/* Architectural Grid & Readability Vignettes */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.06)_1px,transparent_1px)] [background-size:28px_28px] opacity-30"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[#08080C]/85 via-[#08080C]/30 to-transparent"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#08080C] via-transparent to-[#08080C]/50"
              />

              <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
                <div className="grid lg:grid-cols-12 gap-8 items-end">
                  {/* Left Hero Editorial Copy */}
                  <div className="lg:col-span-8 space-y-5">
                    <div className="inline-flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EF233C]/15 border border-[#EF233C]/40 text-xs font-semibold text-[#FF4757]">
                        <Sparkles className="h-3.5 w-3.5" />
                        RENIME Spotlight
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#14141C]/90 border border-[#24242E] text-xs font-semibold text-[#F5F5F7] tabular-nums">
                        <Star className="h-3.5 w-3.5 text-[#EF233C] fill-[#EF233C]" />
                        {currentHero.score !== null
                          ? `${currentHero.score.toFixed(2)} · ${currentHero.scoreSource ?? 'Unrated source'}`
                          : currentHero.contentType === 'manga' ? 'Manga Spotlight' : 'Not rated'}
                      </span>
                      <span className="text-xs text-[#A1A1AA] font-medium tabular-nums">
                        {currentHero.year ?? 'Year unavailable'} · {
                          currentHero.contentType === 'manga'
                            ? 'Manga'
                            : currentHero.contentType === 'movie' ? 'Movie' : 'Anime'
                        }
                        {currentHero.contentType === 'anime'
                          && currentHero.episodes !== null
                          ? ` · ${currentHero.episodes} Episodes`
                          : ''}
                      </span>
                    </div>

                    <div>
                      <p className="text-xs uppercase tracking-[0.22em] text-[#A1A1AA] mb-2">
                        {currentHero.originalTitle}
                        {currentHero.contentType === 'manga'
                          ? ` · Author ${typeof currentHero.customMetadata.author === 'string'
                            ? currentHero.customMetadata.author
                            : 'Not listed'}`
                          : currentHero.studios.length > 0
                            ? ` · Studio ${currentHero.studios.join(', ')}`
                            : ''}
                      </p>
                      <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#F5F5F7] leading-[1.06]">
                        {currentHero.title}
                      </h1>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {[...currentHero.genres, ...currentHero.themes.slice(0, 2)].map((tag) => (
                        <span
                          key={tag}
                          className="px-3 py-1 rounded-full bg-[#14141C]/85 backdrop-blur-md border border-[#24242E] text-xs font-medium text-[#F5F5F7]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    <p className="text-sm sm:text-base text-[#A1A1AA] max-w-2xl leading-relaxed line-clamp-2">
                      {currentHero.synopsis || `Discover ${currentHero.title}, a featured ${currentHero.contentType} selected for the RENIME Spotlight.`}
                    </p>

                    {/* Hero CTAs (Strictly Discovery & Watchlist — NO Play Buttons) */}
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (currentHero.contentType === 'manga') {
                            if (currentHero.externalUrl) {
                              window.open(currentHero.externalUrl, '_blank', 'noopener,noreferrer');
                            }
                            return;
                          }
                          if (currentHero.animeId !== null) {
                            navigate(`/anime/${currentHero.animeId}`);
                          }
                        }}
                        disabled={currentHero.contentType === 'manga'
                          ? !currentHero.externalUrl
                          : currentHero.animeId === null}
                        className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#EF233C] hover:bg-[#FF4757] text-sm font-semibold text-white shadow-lg shadow-[#EF233C]/25 transition-colors"
                      >
                        <span>View Details</span>
                        <ArrowUpRight className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (currentHeroAnimeId === null) return;

                          void liveLibrary.mutate(
                            currentHeroAnimeId,
                            'watchlist',
                            currentHeroWatchStatus ? null : 'plan_to_watch'
                          );
                        }}
                        disabled={currentHeroAnimeId === null}
                        className={`inline-flex items-center gap-2 px-5 py-3.5 rounded-xl text-sm font-semibold border backdrop-blur-md transition-colors ${
                          currentHeroWatchStatus
                            ? 'bg-[#22C55E]/15 border-[#22C55E]/50 text-[#22C55E]'
                            : 'bg-[#14141C]/90 hover:bg-[#1E1E28] border-[#24242E] text-[#F5F5F7]'
                        }`}
                      >
                        {currentHeroWatchStatus ? (
                          <>
                            <Check className="h-4 w-4" />
                            <span>In Watchlist ({currentHeroWatchLabel})</span>
                          </>
                        ) : (
                          <>
                            <Plus className="h-4 w-4" />
                            <span>Add to Watchlist</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Right Hero Slide Controls & Archival Preview */}
                  <div className="lg:col-span-4 flex flex-col items-start lg:items-end justify-end gap-4">
                    <div className="w-full max-w-xs rounded-2xl bg-[#101017]/85 backdrop-blur-xl border border-[#24242E] p-4">
                      <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] mb-2">
                        <span>AI Ranking Configuration</span>
                        <span className="text-[#EF233C] font-semibold">Hybrid V3</span>
                      </div>
                      <div className="space-y-1.5 text-xs">
                        {[
                          ['Popularity', 40],
                          ['Metadata', 21],
                          ['Collaborative (128-d)', 15],
                          ['Transformer (384-d)', 12],
                          ['TF-IDF', 12],
                        ].map(([label, weight]) => (
                          <div key={label} className="flex justify-between gap-2">
                            <span className="text-[#A1A1AA]">{label}</span>
                            <span className="tabular-nums font-medium">{weight}%</span>
                          </div>
                        ))}
                      </div>
                      <p className="mt-2 text-[10px] text-[#A1A1AA]">Personalization weights · not prediction confidence</p>
                    </div>

                    {/* Slide Selector Pills */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Previous featured anime"
                        onClick={() => setHeroIndex((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)}
                        disabled={heroSlides.length < 2}
                        className="p-2.5 rounded-xl bg-[#14141C] border border-[#24242E] hover:border-[#EF233C] text-[#F5F5F7]"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      {heroSlides.map((slide, idx) => (
                        <button
                          key={`${slide.id ?? 'custom'}-${slide.title}`}
                          type="button"
                          aria-label={`Slide ${idx + 1}: ${slide.title}`}
                          onClick={() => setHeroIndex(idx)}
                          className={`h-2.5 rounded-full transition-all ${
                            idx === heroIndex ? 'w-8 bg-[#EF233C]' : 'w-2.5 bg-[#24242E] hover:bg-[#A1A1AA]'
                          }`}
                        />
                      ))}
                      <button
                        type="button"
                        aria-label="Next featured anime"
                        onClick={() => setHeroIndex((prev) => (prev + 1) % heroSlides.length)}
                        disabled={heroSlides.length < 2}
                        className="p-2.5 rounded-xl bg-[#14141C] border border-[#24242E] hover:border-[#EF233C] text-[#F5F5F7]"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>
            )}

            {/* AI-Powered Discovery Search Bar */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-4 relative z-20">
              <div className="rounded-2xl bg-[#101017]/95 backdrop-blur-xl border border-[#24242E] p-4 sm:p-5 shadow-2xl">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setExploreMode('ai');
                    triggerExploreSearch(heroSearchQuery || AI_SEARCH_SUGGESTIONS[0], 'balanced');
                    navigateTo('explore');
                  }}
                  className="flex flex-col md:flex-row gap-3"
                >
                  <div className="flex-1 flex items-center gap-3 px-4 py-3 rounded-xl bg-[#14141C] border border-[#24242E] focus-within:border-[#EF233C]">
                    <Sparkles className="h-4 w-4 text-[#EF233C] shrink-0" />
                    <input
                      value={heroSearchQuery}
                      onChange={(e) => setHeroSearchQuery(e.target.value)}
                      placeholder="Describe a plot, mood, or theme — e.g. 'Anime about time travel and alternate timelines'..."
                      className="w-full bg-transparent text-sm text-[#F5F5F7] placeholder-[#A1A1AA] focus:outline-none"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#EF233C] hover:bg-[#FF4757] text-sm font-semibold text-white transition-colors"
                    >
                      <Search className="h-4 w-4" />
                      <span>Hybrid AI Search</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (heroSearchQuery.trim()) {
                          navigateTo('ai');
                          handleSendChat(heroSearchQuery,'general');
                        } else {
                          navigateTo('ai');
                        }
                      }}
                      className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#14141C] hover:bg-[#1E1E28] border border-[#24242E] text-sm font-medium text-[#F5F5F7]"
                    >
                      <MessageSquare className="h-4 w-4 text-[#EF233C]" />
                      <span className="hidden sm:inline">Ask RENIME AI</span>
                    </button>
                  </div>
                </form>

                {/* Quick Prompt Chips */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] uppercase tracking-wider text-[#A1A1AA] font-semibold">
                    Try Semantic Queries:
                  </span>
                  {AI_SEARCH_SUGGESTIONS.slice(0, 3).map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => {
                        setExploreMode('ai');
                        triggerExploreSearch(prompt, 'balanced');
                        navigateTo('explore');
                      }}
                      className="text-xs px-3 py-1 rounded-full bg-[#14141C] hover:bg-[#EF233C]/15 text-[#A1A1AA] hover:text-[#F5F5F7] border border-[#24242E] hover:border-[#EF233C]/40 transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Platform Dataset & Architecture Telemetry Strip */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-10">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {[
                  { label: 'PostgreSQL Anime Corpus', value: '41,537', sub: 'Full indexed records' },
                  { label: 'Discovery-Eligible Titles', value: '10,872', sub: 'Filtered & embedded' },
                  { label: 'Rating Interactions', value: '24M+', sub: '3.83M CF training matrix' },
                  { label: 'Hybrid V3 Hit Rate@10', value: '76.0%', sub: '+18.61% NDCG@10 vs baseline' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl bg-[#101017] border border-[#24242E] p-4 flex flex-col justify-between"
                  >
                    <span className="text-xs text-[#A1A1AA]">{stat.label}</span>
                    <span className="text-2xl sm:text-3xl font-extrabold text-[#F5F5F7] tabular-nums mt-1">
                      {stat.value}
                    </span>
                    <span className="text-[11px] text-[#22C55E] mt-1">{stat.sub}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* REFERENCE 1 INSPIRED: Spatial Glass Bento — Trending AI Signals + Continue Tracking + Spotlight */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14">
              <div className="grid lg:grid-cols-12 gap-5">
                {/* Left Glass Rail: Live Semantic Signals & Continue Tracking */}
                <div className="lg:col-span-4 rounded-3xl bg-[#101017]/80 backdrop-blur-2xl border border-white/10 p-5 flex flex-col justify-between gap-5 shadow-2xl">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F5F5F7]">
                        <Zap className="h-3.5 w-3.5 text-[#EF233C]" />
                        Trending AI Signals
                      </span>
                      <span className="text-[11px] text-[#A1A1AA]">Hybrid V3</span>
                    </div>
                    <div className="space-y-2.5">
                      {SAMPLE_ANIME_CATALOG.slice(0, 3).map((item) => (
                        <div
                          key={item.id}
                          onClick={() => navigateTo('details', item.id)}
                          className="group flex items-center justify-between gap-3 p-2.5 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/5 cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              style={{ background: background(item) }}
                              className="h-12 w-16 rounded-xl shrink-0 border border-white/10 flex items-center justify-center text-[10px] font-bold text-white/80"
                            >
                              ★ {item.score}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#F5F5F7] truncate group-hover:text-[#FF4757]">
                                {item.title}
                              </p>
                              <p className="text-[11px] text-[#A1A1AA] truncate">
                                {item.genres.slice(0, 2).join(' · ')}
                              </p>
                            </div>
                          </div>
                          <span className="h-7 w-7 rounded-full bg-white/10 group-hover:bg-[#EF233C] flex items-center justify-center shrink-0 transition-colors">
                            <ChevronRight className="h-3.5 w-3.5 text-white" />
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Continue Tracking (Library Status Sync) */}
                  <div className="pt-4 border-t border-white/10">
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="text-xs font-bold text-[#F5F5F7]">Continue Tracking</span>
                      <button
                        type="button"
                        onClick={() => navigateTo('library')}
                        className="text-[11px] text-[#FF4757] hover:underline"
                      >
                        Full Library
                      </button>
                    </div>
                    <div className="space-y-2">
                      {Object.values(library)
                        .filter((e) => e.status === 'Watching' || e.status === 'Plan to Watch')
                        .slice(0, 3)
                        .map((entry) => {
                          const a = SAMPLE_ANIME_CATALOG.find((x) => x.id === entry.animeId);
                          if (!a) return null;
                          return (
                            <div
                              key={a.id}
                              onClick={() => navigateTo('details', a.id)}
                              className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-[#08080C]/70 hover:bg-[#14141C] border border-[#24242E] cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  style={{ background: background(a) }}
                                  className="h-8 w-8 rounded-lg shrink-0 border border-white/10"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-[#F5F5F7] truncate">{a.title}</p>
                                  <p className="text-[10px] text-[#A1A1AA]">{entry.status} · {a.episodes} eps</p>
                                </div>
                              </div>
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#EF233C]/15 text-[#FF4757] font-semibold">
                                Inspect
                              </span>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </div>

                {/* Right Glass Canvas: "You Might Like" Spatial Showcase */}
                <div className="lg:col-span-8 rounded-3xl bg-[#101017]/80 backdrop-blur-2xl border border-white/10 p-6 flex flex-col justify-between gap-5 shadow-2xl">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[11px] uppercase tracking-widest text-[#FF4757] font-semibold">
                        Spatial Discovery Canvas
                      </span>
                      <h2 className="text-xl sm:text-2xl font-extrabold text-[#F5F5F7]">
                        Curated Semantic Matches
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo('explore')}
                      className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#F5F5F7] transition-colors"
                    >
                      See all
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                    {[SAMPLE_ANIME_CATALOG[2], SAMPLE_ANIME_CATALOG[4], SAMPLE_ANIME_CATALOG[7], SAMPLE_ANIME_CATALOG[11]].map(
                      (card) => (
                        <div
                          key={card.id}
                          onClick={() => navigateTo('details', card.id)}
                          style={{ background: background(card) }}
                          className="group relative aspect-[3/4] rounded-2xl border border-white/15 p-3.5 flex flex-col justify-between cursor-pointer overflow-hidden"
                        >
                          <div className="flex items-center justify-between">
                            <span className="px-2.5 py-0.5 rounded-full bg-black/45 backdrop-blur-md text-[10px] font-semibold text-white">
                              {card.genres[0]}
                            </span>
                            <button
                              type="button"
                              aria-label={`Save ${card.title}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleWatchlist(card.id);
                              }}
                              className="h-7 w-7 rounded-full bg-white text-[#08080C] flex items-center justify-center shadow-md hover:scale-105 transition-transform"
                            >
                              {library[card.id] ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                            </button>
                          </div>

                          <div className="bg-gradient-to-t from-black/90 via-black/60 to-transparent -mx-3.5 -mb-3.5 p-3.5 pt-8">
                            <p className="text-xs font-extrabold text-white line-clamp-1">{card.title}</p>
                            <p className="text-[10px] text-white/70 line-clamp-2 mt-0.5">{card.synopsis}</p>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Personalized Row (Only shown when signed in) */}
            {isAuthenticated && (
              <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14">
                <div className="flex items-end justify-between mb-5">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#EF233C] uppercase tracking-wider mb-1">
                      <Brain className="h-3.5 w-3.5" />
                      <span>Hybrid V3 Personalization · Seeded by your library</span>
                    </div>
                    <h2 className="text-2xl font-bold tracking-tight">Recommended For {userProfile.username}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('for-you')}
                    className="text-xs font-semibold text-[#A1A1AA] hover:text-[#F5F5F7] inline-flex items-center gap-1"
                  >
                    <span>Explainable Dashboard</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                  {[SAMPLE_ANIME_CATALOG[3], SAMPLE_ANIME_CATALOG[6], SAMPLE_ANIME_CATALOG[8], SAMPLE_ANIME_CATALOG[7], SAMPLE_ANIME_CATALOG[5]].map(
                    (anime) => (
                      <AnimeCard
                        key={anime.id}
                        anime={anime}
                        inWatchlist={Boolean(library[anime.id])}
                        isFavorite={Boolean(library[anime.id]?.isFavorite)}
                        userRating={library[anime.id]?.userRating}
                        explanation={`Matches your affinity for ${anime.genres[0]} & ${anime.themes[0]}`}
                        onSelect={(id) => navigateTo('details', id)}
                        onToggleWatchlist={toggleWatchlist}
                        onToggleFavorite={toggleFavorite}
                      />
                    )
                  )}
                </div>
              </section>
            )}

            {/* Popular Anime Section */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14">
              <div className="flex items-end justify-between mb-5">
                <div>
                  <span className="text-xs uppercase tracking-wider text-[#A1A1AA]">GET /anime/popular</span>
                  <h2 className="text-2xl font-bold tracking-tight">Popular Anime</h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setExploreMode('catalog');
                    setSortBy('popularity');
                    navigateTo('explore');
                  }}
                  className="text-xs font-semibold text-[#A1A1AA] hover:text-[#F5F5F7] inline-flex items-center gap-1"
                >
                  <span>Browse All</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <LiveAnimeRow kind="popular" onSelect={(id) => navigate(`/anime/${id}`)} />
            </section>

            {/* Editorial Vertical Genre Columns (Inspired by Reference #2) */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14">
              <div className="mb-6">
                <span className="text-xs uppercase tracking-wider text-[#A1A1AA]">Curated Taxonomies</span>
                <h2 className="text-2xl font-bold tracking-tight">Discover by Narrative Domain</h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-center py-2">
                {GENRE_COLLECTIONS.map((col, idx) => {
                  const staggerOffset =
                    idx % 3 === 0 ? 'lg:-translate-y-3' : idx % 3 === 1 ? 'lg:translate-y-3' : 'lg:translate-y-0';
                  return (
                    <button
                      key={col.name}
                      type="button"
                      onClick={() => {
                        setSelectedGenre(col.name);
                        setExploreMode('catalog');
                        navigateTo('explore');
                      }}
                      style={{ background: col.gradient }}
                      className={`group relative h-64 rounded-2xl border border-[#24242E] hover:border-[#EF233C] p-4 flex flex-col justify-between text-left overflow-hidden transition-all duration-300 hover:-translate-y-1 ${staggerOffset}`}
                    >
                      <span className="text-[11px] font-medium text-white/70 tabular-nums">{col.count}</span>
                      <div>
                        <h3 className="text-lg font-extrabold text-white group-hover:text-[#FF4757] transition-colors">
                          {col.name}
                        </h3>
                        <p className="text-xs text-[#A1A1AA] mt-1 line-clamp-2">{col.subtitle}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* REFERENCE 3 INSPIRED: High-Contrast VS AI Comparator + Orbital Discovery Constellation */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-16 space-y-10">
              {/* Head-to-Head VS AI Comparator */}
              {(() => {
                const leftAnime = SAMPLE_ANIME_CATALOG.find((a) => a.id === vsLeftId) || SAMPLE_ANIME_CATALOG[1];
                const rightAnime = SAMPLE_ANIME_CATALOG.find((a) => a.id === vsRightId) || SAMPLE_ANIME_CATALOG[0];
                const sharedGenres = leftAnime.genres.filter((g) => rightAnime.genres.includes(g));
                return (
                  <div className="relative rounded-3xl bg-[#0D0D14] border border-[#24242E] overflow-hidden p-6 sm:p-8">
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-[linear-gradient(115deg,rgba(239,35,60,0.16)_0%,transparent_48%,rgba(56,189,248,0.14)_100%)]"
                    />
                    <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                      <div>
                        <span className="text-xs uppercase tracking-widest text-[#EF233C] font-bold">
                          Interactive Neural Contrast
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                          Head-to-Head Anime Comparator
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigateTo('ai');
                          handleSendChat(`Compare ${leftAnime.title} and ${rightAnime.title}.`,'general');
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EF233C] hover:bg-[#FF4757] text-xs font-bold text-white shadow-lg shadow-[#EF233C]/25"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Synthesize AI Comparison</span>
                      </button>
                    </div>

                    <div className="relative z-10 grid md:grid-cols-11 gap-4 items-center">
                      {/* Left Fighter Card */}
                      <div
                        style={{ background: background(leftAnime) }}
                        className="md:col-span-5 rounded-2xl border border-white/15 p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <select
                            aria-label="Select first anime to compare"
                            value={vsLeftId}
                            onChange={(e) => setVsLeftId(Number(e.target.value))}
                            className="rounded-lg bg-black/60 border border-white/15 px-3 py-1.5 text-xs font-bold text-white"
                          >
                            {SAMPLE_ANIME_CATALOG.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.title}
                              </option>
                            ))}
                          </select>
                          <span className="text-xs font-black text-white tabular-nums">★ {leftAnime.score}</span>
                        </div>
                        <h3 className="text-xl font-black text-white">{leftAnime.title}</h3>
                        <p className="text-xs text-white/80 line-clamp-2">{leftAnime.synopsis}</p>
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-black/50 text-white/90">{leftAnime.studios[0]}</span>
                          <span className="px-2 py-0.5 rounded bg-black/50 text-white/90">{leftAnime.episodes} eps</span>
                          <span className="px-2 py-0.5 rounded bg-black/50 text-white/90">{leftAnime.year}</span>
                        </div>
                      </div>

                      {/* Center Angled VS Badge */}
                      <div className="md:col-span-1 flex flex-col items-center justify-center py-2">
                        <div className="h-12 w-12 rounded-2xl rotate-12 bg-[#EF233C] border-2 border-white/20 flex items-center justify-center shadow-xl shadow-[#EF233C]/40">
                          <span className="-rotate-12 font-black italic text-base text-white tracking-tighter">
                            VS
                          </span>
                        </div>
                        <span className="text-[10px] text-[#A1A1AA] mt-2 text-center">
                          {sharedGenres.length > 0 ? `${sharedGenres.length} shared genres` : 'Cross-genre'}
                        </span>
                      </div>

                      {/* Right Fighter Card */}
                      <div
                        style={{ background: background(rightAnime) }}
                        className="md:col-span-5 rounded-2xl border border-white/15 p-5 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <select
                            aria-label="Select second anime to compare"
                            value={vsRightId}
                            onChange={(e) => setVsRightId(Number(e.target.value))}
                            className="rounded-lg bg-black/60 border border-white/15 px-3 py-1.5 text-xs font-bold text-white"
                          >
                            {SAMPLE_ANIME_CATALOG.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.title}
                              </option>
                            ))}
                          </select>
                          <span className="text-xs font-black text-white tabular-nums">★ {rightAnime.score}</span>
                        </div>
                        <h3 className="text-xl font-black text-white">{rightAnime.title}</h3>
                        <p className="text-xs text-white/80 line-clamp-2">{rightAnime.synopsis}</p>
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          <span className="px-2 py-0.5 rounded bg-black/50 text-white/90">{rightAnime.studios[0]}</span>
                          <span className="px-2 py-0.5 rounded bg-black/50 text-white/90">{rightAnime.episodes} eps</span>
                          <span className="px-2 py-0.5 rounded bg-black/50 text-white/90">{rightAnime.year}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Orbital Discovery Constellation Arc (Inspired by Reference #3 bottom arc) */}
              {(() => {
                const arcItems = SAMPLE_ANIME_CATALOG.slice(0, 7);
                const activeOrbital = arcItems[orbitalIndex] || arcItems[2];
                return (
                  <div className="rounded-3xl bg-[#0A0A0F] border border-[#24242E] p-6 sm:p-10 text-center overflow-hidden">
                    <div className="flex items-center justify-center gap-3 sm:gap-5 pt-4 pb-6 overflow-x-auto">
                      {arcItems.map((item, idx) => {
                        const dist = Math.abs(idx - 3);
                        const arcTranslate = dist === 0 ? 'translate-y-0' : dist === 1 ? 'translate-y-3' : dist === 2 ? 'translate-y-7' : 'translate-y-12';
                        const arcRotate = (idx - 3) * 6;
                        const isSelected = idx === orbitalIndex;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setOrbitalIndex(idx)}
                            style={{
                              background: background(item),
                              transform: `rotate(${arcRotate}deg)`,
                            }}
                            className={`shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border transition-all duration-300 flex flex-col items-center justify-center p-1.5 ${arcTranslate} ${
                              isSelected
                                ? 'border-[#EF233C] ring-2 ring-[#EF233C]/50 scale-110 shadow-xl shadow-[#EF233C]/25'
                                : 'border-white/15 opacity-75 hover:opacity-100'
                            }`}
                          >
                            <span className="text-[10px] font-bold text-white tabular-nums">★ {item.score}</span>
                            <span className="text-[9px] text-white/80 line-clamp-1 mt-0.5">{item.title}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="max-w-lg mx-auto mt-6 space-y-2.5">
                      <span className="text-[11px] uppercase tracking-[0.2em] text-[#EF233C] font-bold">
                        Neural Universe Constellation
                      </span>
                      <h3 className="text-2xl font-extrabold text-[#F5F5F7]">{activeOrbital.title}</h3>
                      <p className="text-xs text-[#A1A1AA] line-clamp-2">{activeOrbital.synopsis}</p>
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => navigateTo('details', activeOrbital.id)}
                          className="px-5 py-2.5 rounded-full bg-[#F5F5F7] hover:bg-white text-[#08080C] text-xs font-bold transition-colors"
                        >
                          Explore Node #{activeOrbital.id}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </section>

            {/* Top-Rated & Latest Split */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14">
              <div className="flex items-end justify-between mb-5">
                <div>
                  <span className="text-xs uppercase tracking-wider text-[#A1A1AA]">GET /anime/top-rated & /latest</span>
                  <h2 className="text-2xl font-bold tracking-tight">Critically Acclaimed & Recent Releases</h2>
                </div>
              </div>
              <LiveAnimeRow kind="topRated" onSelect={(id) => navigate(`/anime/${id}`)} />
              <h3 className="text-xl font-bold mt-8 mb-4">Latest in the catalog</h3>
              <LiveAnimeRow kind="latest" onSelect={(id) => navigate(`/anime/${id}`)} />
            </section>

            {/* RENIME AI Flagship Promotional Banner */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-16">
              <div className="rounded-3xl bg-gradient-to-br from-[#14141C] via-[#101017] to-[#230B12] border border-[#24242E] p-6 sm:p-10 grid lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7 space-y-4">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EF233C]/15 border border-[#EF233C]/40 text-xs font-semibold text-[#FF4757]">
                    <Cpu className="h-3.5 w-3.5" />
                    Retrieval-Augmented Generation · Groq + pgvector
                  </span>
                  <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                    Converse with Your Anime Knowledge Graph.
                  </h2>
                  <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                    Ask complex comparative questions, identify half-remembered plots, or request spoiler-free recommendations grounded directly in 10,872 curated records and your personal watch history.
                  </p>
                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => navigateTo('ai')}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#EF233C] hover:bg-[#FF4757] text-sm font-semibold text-white transition-colors"
                    >
                      <MessageSquare className="h-4 w-4" />
                      <span>Launch RENIME AI</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('intelligence')}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#14141C] hover:bg-[#1E1E28] border border-[#24242E] text-sm font-semibold text-[#F5F5F7] transition-colors"
                    >
                      <BarChart3 className="h-4 w-4 text-[#EF233C]" />
                      <span>Inspect ML Architecture</span>
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-2xl bg-[#08080C]/90 border border-[#24242E] p-5 space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#A1A1AA] border-b border-[#24242E] pb-2.5">
                    <span className="font-semibold text-[#F5F5F7]">Live RAG Pipeline Preview</span>
                    <span className="text-[#22C55E] tabular-nums">384-d + Cross-Encoder</span>
                  </div>
                  <div className="rounded-xl bg-[#14141C] p-3 text-xs text-[#F5F5F7]">
                    "Compare Death Note and Steins;Gate without spoilers."
                  </div>
                  <div className="rounded-xl bg-[#101017] border border-[#EF233C]/30 p-3 text-xs text-[#A1A1AA] space-y-1.5">
                    <p className="text-[#F5F5F7] font-medium">
                      Grounded synthesis across Anime #1535 & #9253:
                    </p>
                    <p>
                      Both center on obsessive protagonists confronting irreversible power—Light through deductive warfare, Okabe through temporal causality.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ===================================================================
            PAGE 2 — EXPLORE & DISCOVERY
           =================================================================== */}
        {activeRoute === 'explore' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-12">
            {/* Header & Mode Switcher */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-xs uppercase tracking-widest text-[#EF233C] font-semibold mb-1">
                  Discovery Engine · 10,872 Eligible Titles
                </p>
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Explore & Semantic Search</h1>
              </div>

              {/* Dual Discovery Mode Switcher */}
              <div className="inline-flex p-1 rounded-xl bg-[#101017] border border-[#24242E]">
                <button
                  type="button"
                  onClick={() => setExploreMode('ai')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    exploreMode === 'ai'
                      ? 'bg-[#EF233C] text-white'
                      : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>AI Natural Language</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExploreMode('catalog')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    exploreMode === 'catalog'
                      ? 'bg-[#EF233C] text-white'
                      : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
                  }`}
                >
                  <Filter className="h-3.5 w-3.5" />
                  <span>Catalog Browse</span>
                </button>
              </div>
            </div>

            {/* REFERENCE 4 INSPIRED: Interactive Archival Spine Shelf (Kurosawa-style Spine & Centerpiece Focus) */}
            {(() => {
              const shelfItems = SAMPLE_ANIME_CATALOG.filter((a) => {
                if (spineEra === '2020s') return a.year >= 2020;
                if (spineEra === '2010s') return a.year >= 2010 && a.year < 2020;
                if (spineEra === '2000s') return a.year >= 2000 && a.year < 2010;
                return true;
              });
              const focusedAnime =
                shelfItems.find((a) => a.id === spineFocusId) || shelfItems[0] || SAMPLE_ANIME_CATALOG[0];

              return (
                <section className="mb-8 rounded-3xl bg-[#0D0D12] border border-[#24242E] p-5 sm:p-7 overflow-hidden">
                  {/* Top Era Filter Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black tracking-widest uppercase text-[#EF233C]">
                        ARCHIVAL SHELF
                      </span>
                      <span className="text-xs text-[#A1A1AA]">· Click any spine to inspect</span>
                    </div>
                    <div className="inline-flex border border-[#24242E] rounded-lg overflow-hidden text-[11px] font-semibold">
                      {(
                        [
                          { id: 'ALL', label: 'ALL / すべて' },
                          { id: '2000s', label: '2000s' },
                          { id: '2010s', label: '2010s' },
                          { id: '2020s', label: '2020s' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setSpineEra(tab.id)}
                          className={`px-3 py-1.5 border-r last:border-r-0 border-[#24242E] transition-colors ${
                            spineEra === tab.id
                              ? 'bg-[#F5F5F7] text-[#08080C]'
                              : 'bg-[#14141C] text-[#A1A1AA] hover:text-white'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Horizontal Spine Row with Tilted Centerpiece Focus */}
                  <div className="flex items-center justify-center gap-2 sm:gap-3 overflow-x-auto py-4 px-2">
                    {shelfItems.map((item) => {
                      const isCenter = item.id === focusedAnime.id;
                      if (isCenter) {
                        return (
                          <div
                            key={item.id}
                            onClick={() => navigateTo('details', item.id)}
                            style={{ background: background(item) }}
                            className="shrink-0 w-44 sm:w-52 h-64 rounded-xl border-2 border-[#EF233C] -rotate-2 p-4 flex flex-col justify-between cursor-pointer shadow-2xl shadow-[#EF233C]/20 transition-all duration-300"
                          >
                            <div className="flex items-center justify-between text-[10px] font-bold text-white/80">
                              <span>{item.studios[0]}</span>
                              <span className="tabular-nums">★ {item.score}</span>
                            </div>
                            <div>
                              <p className="text-xs text-white/75 font-medium">{item.originalTitle}</p>
                              <h3 className="text-lg font-black text-white leading-tight mt-0.5">{item.title}</h3>
                            </div>
                            <span className="inline-flex items-center justify-center py-1.5 rounded-lg bg-[#EF233C] text-[11px] font-bold text-white">
                              Open Dossier
                            </span>
                          </div>
                        );
                      }

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSpineFocusId(item.id)}
                          style={{ background: background(item) }}
                          className="shrink-0 w-10 sm:w-12 h-60 rounded-md border border-white/15 hover:border-[#EF233C] hover:-translate-y-1.5 transition-all duration-200 flex flex-col items-center justify-between py-3 px-1 overflow-hidden"
                          title={item.title}
                        >
                          <span className="text-[9px] font-bold text-white/70 tabular-nums">{item.year}</span>
                          <span
                            style={{ writingMode: 'vertical-rl' }}
                            className="text-[11px] font-bold tracking-wider text-white/90 line-clamp-1 rotate-180 max-h-40 overflow-hidden"
                          >
                            {item.title}
                          </span>
                          <span className="h-1.5 w-1.5 rounded-full bg-[#EF233C]" />
                        </button>
                      );
                    })}
                  </div>

                  {/* Archival Caption Underneath */}
                  <div className="text-center mt-3 space-y-0.5">
                    <h4 className="text-lg font-bold text-[#F5F5F7]">{focusedAnime.title}</h4>
                    <p className="text-xs font-semibold text-[#EF233C] tracking-wider">
                      {focusedAnime.originalTitle}
                    </p>
                    <p className="text-[11px] text-[#A1A1AA] tabular-nums">
                      {focusedAnime.year} · {focusedAnime.type} · {focusedAnime.episodes} Episodes
                    </p>
                  </div>
                </section>
              );
            })()}

            {/* Search Panel */}
            <div className="rounded-2xl bg-[#101017] border border-[#24242E] p-5 mb-6 space-y-4">
              {exploreMode === 'ai' ? (
                <>
                  <div className="flex flex-col lg:flex-row gap-3">
                    <div className="flex-1 flex items-center gap-3 px-4 py-3 rounded-xl bg-[#14141C] border border-[#24242E] focus-within:border-[#EF233C]">
                      <Brain className="h-4 w-4 text-[#EF233C] shrink-0" />
                      <input
                        value={aiQuery}
                        onChange={(e) => setAiQuery(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') triggerExploreSearch(); }}
                        maxLength={500}
                        placeholder="Describe characters, plot mechanics, tone, or themes..."
                        className="w-full bg-transparent text-sm text-[#F5F5F7] placeholder-[#A1A1AA] focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => triggerExploreSearch()}
                      className="px-6 py-3 rounded-xl bg-[#EF233C] hover:bg-[#FF4757] text-sm font-semibold text-white transition-colors"
                    >
                      Run Hybrid Retrieval
                    </button>
                  </div>

                  {/* Three AI Search Modes (Fast / Balanced / Deep) */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#A1A1AA]">Reranking Depth:</span>
                      {(
                        [
                          { id: 'fast', label: 'Fast', desc: 'Hybrid retrieval only (no cross-encoder)' },
                          { id: 'balanced', label: 'Balanced', desc: 'Reranks top 30 candidates' },
                          { id: 'deep', label: 'Deep', desc: 'Reranks top 100 candidates' },
                        ] as const
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => triggerExploreSearch(undefined, mode.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            searchDepth === mode.id
                              ? 'bg-[#EF233C]/20 border-[#EF233C] text-[#F5F5F7]'
                              : 'bg-[#14141C] border-[#24242E] text-[#A1A1AA] hover:text-[#F5F5F7]'
                          }`}
                        >
                          {mode.label} · <span className="opacity-80">{mode.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {searchDepth === 'deep' && (
                    <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2 text-xs text-amber-200">
                      <Clock className="h-4 w-4 text-amber-400 shrink-0" />
                      <span>
                        Deep search evaluates the top 100 candidates with the cross-encoder reranker for stronger relevance and may take longer to respond.
                      </span>
                    </div>
                  )}

                  {/* Sample Natural Language Prompts */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] uppercase tracking-wider text-[#A1A1AA]">Example Prompts:</span>
                    {AI_SEARCH_SUGGESTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => triggerExploreSearch(q)}
                        className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                          aiQuery === q
                            ? 'bg-[#EF233C]/15 border-[#EF233C] text-[#F5F5F7]'
                            : 'bg-[#14141C] border-[#24242E] text-[#A1A1AA] hover:text-[#F5F5F7]'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[#14141C] border border-[#24242E] focus-within:border-[#EF233C]">
                  <Search className="h-4 w-4 text-[#EF233C]" />
                  <input
                    value={catalogQuery}
                    onChange={(e) => setCatalogQuery(e.target.value)}
                    placeholder="Search English, Japanese or alternative titles..."
                    className="w-full bg-transparent text-sm text-[#F5F5F7] placeholder-[#A1A1AA] focus:outline-none"
                  />
                </div>
              )}

              {/* Structured Filters Row */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2 border-t border-[#24242E]">
                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Genre</label>
                  <select
                    value={selectedGenre}
                    onChange={(e) => setSelectedGenre(e.target.value)}
                    className="w-full rounded-lg bg-[#14141C] border border-[#24242E] px-3 py-2 text-xs text-[#F5F5F7]"
                  >
                    {['All', 'Action', 'Adventure', 'Drama', 'Fantasy', 'Mystery', 'Romance', 'Sci-Fi', 'Supernatural', 'Suspense'].map(
                      (g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Format Type</label>
                  <select
                    value={selectedType}
                    onChange={(e) => setSelectedType(e.target.value)}
                    className="w-full rounded-lg bg-[#14141C] border border-[#24242E] px-3 py-2 text-xs text-[#F5F5F7]"
                  >
                    {['All', 'TV', 'Movie'].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Release Year</label>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    className="w-full rounded-lg bg-[#14141C] border border-[#24242E] px-3 py-2 text-xs text-[#F5F5F7]"
                  >
                    <option value="All">All Years</option>
                    {Array.from({length: 127}, (_, i) => 2026 - i).map(y => <option key={y} value={String(y)}>{y}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Min Score ({minRating > 0 ? minRating.toFixed(1) : 'Any'})</label>
                  <select
                    value={minRating}
                    onChange={(e) => setMinRating(Number(e.target.value))}
                    className="w-full rounded-lg bg-[#14141C] border border-[#24242E] px-3 py-2 text-xs text-[#F5F5F7]"
                  >
                    <option value={0}>Any Score</option>
                    <option value={8.5}>8.50 +</option>
                    <option value={8.8}>8.80 +</option>
                    <option value={9.0}>9.00 +</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[#A1A1AA] mb-1">Sort Order</label>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    disabled={exploreMode === 'ai'}
                    className="w-full rounded-lg bg-[#14141C] border border-[#24242E] px-3 py-2 text-xs text-[#F5F5F7] disabled:opacity-50"
                  >
                    <option value="popularity">Popularity</option>
                    <option value="rating">Highest Rating</option>
                    <option value="newest">Newest Year</option>
                    <option value="title">Title (A–Z)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Active Filter Indicators */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-[#A1A1AA] tabular-nums">
                  Showing <strong className="text-[#F5F5F7]">{exploreResults.length}</strong> of {totalMatches} live {exploreMode === 'ai' ? 'retrieved results' : 'catalog matches'} {exploreLatency !== null && `· ${exploreLatency.toFixed(0)} ms backend latency`}
                </span>
                {selectedGenre !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setSelectedGenre('All')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EF233C]/15 border border-[#EF233C]/40 text-xs text-[#FF4757]"
                  >
                    Genre: {selectedGenre} <X className="h-3 w-3" />
                  </button>
                )}
                {selectedType !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setSelectedType('All')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EF233C]/15 border border-[#EF233C]/40 text-xs text-[#FF4757]"
                  >
                    Type: {selectedType} <X className="h-3 w-3" />
                  </button>
                )}
                {selectedYear !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setSelectedYear('All')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EF233C]/15 border border-[#EF233C]/40 text-xs text-[#FF4757]"
                  >
                    Year: {selectedYear} <X className="h-3 w-3" />
                  </button>
                )}
                {minRating > 0 && (
                  <button
                    type="button"
                    onClick={() => setMinRating(0)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EF233C]/15 border border-[#EF233C]/40 text-xs text-[#FF4757]"
                  >
                    Score ≥ {minRating} <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {(selectedGenre !== 'All' || selectedType !== 'All' || selectedYear !== 'All' || minRating > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGenre('All');
                    setSelectedType('All');
                    setSelectedYear('All');
                    setMinRating(0);
                  }}
                  className="text-xs text-[#A1A1AA] hover:text-white underline"
                >
                  Reset all filters
                </button>
              )}
            </div>

            {/* Loading Skeletons vs Results Grid vs Empty State */}
            {isExploreLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="rounded-xl bg-[#14141C] border border-[#24242E] p-3 animate-pulse space-y-3">
                    <div className="aspect-[3/4] rounded-lg bg-[#1E1E28]" />
                    <div className="h-4 w-3/4 rounded bg-[#1E1E28]" />
                    <div className="h-3 w-1/2 rounded bg-[#1E1E28]" />
                  </div>
                ))}
              </div>
            ) : exploreError ? (
              <div className="p-6 rounded-xl border border-red-500/30 text-red-300">Search failed: {exploreError}. Check the backend and retry. <button className="underline" onClick={() => setSearchRevision(v => v + 1)}>Retry</button></div>
            ) : exploreResults.length === 0 ? (
              <div className="rounded-2xl bg-[#101017] border border-[#24242E] p-12 text-center space-y-3">
                <Compass className="h-10 w-10 text-[#A1A1AA] mx-auto" />
                <h3 className="text-lg font-bold">No matching titles in current filter slice</h3>
                <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">
                  Broaden your score threshold or switch to AI Natural Language Search to match narrative themes semantically.
                </p>
              </div>
            ) : (
              <LiveExploreGrid items={exploreResults} ai={exploreMode === 'ai'} onSelect={id => navigate(`/anime/${id}`)} />
            )}
            {exploreMode === 'catalog' && totalPages > 1 && !isExploreLoading && !exploreError && <div className="flex justify-center items-center gap-4 mt-8"><button disabled={catalogPage <= 1} onClick={() => setCatalogPage(p => p - 1)} className="px-4 py-2 rounded-lg border border-[#24242E] disabled:opacity-40">Previous</button><span>Page {catalogPage} of {totalPages}</span><button disabled={catalogPage >= totalPages} onClick={() => setCatalogPage(p => p + 1)} className="px-4 py-2 rounded-lg border border-[#24242E] disabled:opacity-40">Next</button></div>}

          </div>
        )}

        {/* ===================================================================
            PAGE 3 — ANIME DETAILS
           =================================================================== */}
        {activeRoute === 'live-details' && liveAnimeMatch && <LiveAnimeDetails key={liveAnimeMatch[1]} id={Number(liveAnimeMatch[1])} onSelect={(id) => navigate(`/anime/${id}`)} onBack={() => navigate('/explore')} controls={<LibraryControls id={Number(liveAnimeMatch[1])} state={liveLibrary} authenticated={isAuthenticated} onLogin={()=>navigate('/login',{state:{from:pathname}})}/>} />}
        {activeRoute === 'details' && (
          <div className="pb-16">
            {/* Cinematic Backdrop Header (With explicit fallback when hasBannerArt === false) */}
            <div className="relative pt-24 pb-10 border-b border-[#24242E] overflow-hidden">
              {selectedAnime.hasBannerArt && selectedAnime.bannerGradient ? (
                <div
                  style={{ background: background(selectedAnime, true) }}
                  className="absolute inset-0"
                />
              ) : (
                /* Fallback Backdrop Treatment when High-Resolution Banner Art is Unavailable */
                <div className="absolute inset-0 bg-gradient-to-br from-[#14141C] via-[#0E0E14] to-[#08080C]">
                  <div className="absolute inset-0 flex items-center justify-end pr-10 opacity-[0.06] select-none pointer-events-none">
                    <span className="text-8xl font-black tracking-tighter">{selectedAnime.originalTitle}</span>
                  </div>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#08080C] via-[#08080C]/65 to-transparent" />

              <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <button
                  type="button"
                  onClick={() => navigateTo('explore')}
                  className="inline-flex items-center gap-1.5 text-xs text-[#A1A1AA] hover:text-white mb-6"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Back to Discovery</span>
                </button>

                <div className="grid md:grid-cols-12 gap-8 items-start">
                  {/* Left Poster Card */}
                  <div className="md:col-span-4 lg:col-span-3">
                    <div
                      style={{ background: background(selectedAnime) }}
                      className="aspect-[3/4] rounded-2xl border border-[#24242E] p-6 flex flex-col justify-between shadow-2xl"
                    >
                      <div className="flex justify-between items-center">
                        <span className="px-2.5 py-1 rounded-md bg-[#08080C]/80 text-xs font-bold text-white tabular-nums">
                          Rank #{selectedAnime.popularityRank}
                        </span>
                        {!selectedAnime.hasBannerArt && (
                          <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] text-[#A1A1AA]">
                            Poster Fallback Art
                          </span>
                        )}
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-widest text-white/60">{selectedAnime.studios.join(' · ')}</p>
                        <p className="text-2xl font-extrabold text-white mt-1">{selectedAnime.originalTitle}</p>
                      </div>
                      <div className="text-xs text-white/75 tabular-nums">
                        ID #{selectedAnime.id} · {selectedAnime.source}
                      </div>
                    </div>
                  </div>

                  {/* Right Metadata & Interactive Library Controls */}
                  <div className="md:col-span-8 lg:col-span-9 space-y-5">
                    <div>
                      <p className="text-sm text-[#A1A1AA] font-medium">{selectedAnime.originalTitle}</p>
                      <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight mt-1">
                        {selectedAnime.title}
                      </h1>
                    </div>

                    {/* Key Telemetry Pills */}
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#14141C] border border-[#24242E]">
                        <Star className="h-4 w-4 text-[#EF233C] fill-[#EF233C]" />
                        <span className="font-bold text-sm tabular-nums">{selectedAnime.score.toFixed(2)}</span>
                        <span className="text-xs text-[#A1A1AA] tabular-nums">({selectedAnime.ratingCount} ratings)</span>
                      </div>
                      <span className="px-3 py-1.5 rounded-xl bg-[#14141C] border border-[#24242E] text-xs font-medium tabular-nums">
                        {selectedAnime.year} · {selectedAnime.type}
                      </span>
                      <span className="px-3 py-1.5 rounded-xl bg-[#14141C] border border-[#24242E] text-xs font-medium tabular-nums">
                        {selectedAnime.episodes} Episodes · {selectedAnime.duration}
                      </span>
                      <span className="px-3 py-1.5 rounded-xl bg-[#14141C] border border-[#24242E] text-xs font-medium">
                        {selectedAnime.contentRating}
                      </span>
                    </div>

                    {/* User Watchlist, Favorite & 1–10 Rating Controls */}
                    <div className="rounded-2xl bg-[#101017]/95 border border-[#24242E] p-4 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => toggleWatchlist(selectedAnime.id)}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                          library[selectedAnime.id]
                            ? 'bg-[#22C55E]/20 text-[#22C55E] border border-[#22C55E]/40'
                            : 'bg-[#EF233C] text-white hover:bg-[#FF4757]'
                        }`}
                      >
                        {library[selectedAnime.id] ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        <span>{library[selectedAnime.id] ? 'In Watchlist' : 'Add to Watchlist'}</span>
                      </button>

                      {/* Watch Status Selector */}
                      <select
                        aria-label="Watch status"
                        value={library[selectedAnime.id]?.status || 'Plan to Watch'}
                        onChange={(e) => updateWatchStatus(selectedAnime.id, e.target.value as WatchStatus)}
                        className="rounded-xl bg-[#14141C] border border-[#24242E] px-3.5 py-2.5 text-xs font-medium text-[#F5F5F7]"
                      >
                        {(['Watching', 'Completed', 'Plan to Watch', 'On Hold', 'Dropped'] as WatchStatus[]).map((st) => (
                          <option key={st} value={st}>
                            Status: {st}
                          </option>
                        ))}
                      </select>

                      {/* 1–10 User Rating Selector */}
                      <select
                        aria-label="Your rating from 1 to 10"
                        value={library[selectedAnime.id]?.userRating ?? ''}
                        onChange={(e) => {
                          if (e.target.value) updateUserRating(selectedAnime.id, Number(e.target.value));
                        }}
                        className="rounded-xl bg-[#14141C] border border-[#24242E] px-3.5 py-2.5 text-xs font-medium text-[#F5F5F7] tabular-nums"
                      >
                        <option value="">Rate (1–10)</option>
                        {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            Your Score: {n} / 10
                          </option>
                        ))}
                      </select>

                      {/* Favorite Toggle */}
                      <button
                        type="button"
                        onClick={() => toggleFavorite(selectedAnime.id)}
                        className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                          library[selectedAnime.id]?.isFavorite
                            ? 'bg-[#EF233C]/20 border-[#EF233C] text-[#FF4757]'
                            : 'bg-[#14141C] border-[#24242E] text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 ${library[selectedAnime.id]?.isFavorite ? 'fill-[#EF233C] text-[#EF233C]' : ''}`}
                        />
                        <span>{library[selectedAnime.id]?.isFavorite ? 'Favorited' : 'Favorite'}</span>
                      </button>
                    </div>

                    {/* Synopsis & Structured Production Metadata */}
                    <p className="text-sm sm:text-base text-[#F5F5F7]/90 leading-relaxed">
                      {selectedAnime.synopsis}
                    </p>

                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                      <div className="rounded-xl bg-[#101017] border border-[#24242E] p-3">
                        <span className="text-[11px] text-[#A1A1AA] block">Studios</span>
                        <span className="text-xs font-semibold text-[#F5F5F7]">{selectedAnime.studios.join(', ')}</span>
                      </div>
                      <div className="rounded-xl bg-[#101017] border border-[#24242E] p-3">
                        <span className="text-[11px] text-[#A1A1AA] block">Producers</span>
                        <span className="text-xs font-semibold text-[#F5F5F7] line-clamp-1">
                          {selectedAnime.producers.join(', ')}
                        </span>
                      </div>
                      <div className="rounded-xl bg-[#101017] border border-[#24242E] p-3">
                        <span className="text-[11px] text-[#A1A1AA] block">Source Material</span>
                        <span className="text-xs font-semibold text-[#F5F5F7]">{selectedAnime.source}</span>
                      </div>
                      <div className="rounded-xl bg-[#101017] border border-[#24242E] p-3">
                        <span className="text-[11px] text-[#A1A1AA] block">Genres & Themes</span>
                        <span className="text-xs font-semibold text-[#F5F5F7] line-clamp-1">
                          {[...selectedAnime.genres, ...selectedAnime.themes].join(', ')}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* AI-Generated Similar Anime + Explainability Contributions */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
                <div>
                  <span className="text-xs uppercase tracking-wider text-[#EF233C] font-semibold">
                    GET /anime/{selectedAnime.id}/similar · Explainable Retrieval
                  </span>
                  <h2 className="text-2xl font-bold tracking-tight">AI-Generated Similar Anime</h2>
                </div>
                <p className="text-xs text-[#A1A1AA]">
                  Click "Why recommended?" on any match to inspect shared metadata and model contributions.
                </p>
              </div>

              <div className="grid md:grid-cols-2 gap-5">
                {selectedAnime.similarIds
                  .map((id) => SAMPLE_ANIME_CATALOG.find((a) => a.id === id))
                  .filter((a): a is AnimeRecord => Boolean(a))
                  .map((sim) => {
                    const sharedGenres = sim.genres.filter((g) => selectedAnime.genres.includes(g));
                    const sharedThemes = sim.themes.filter((t) => selectedAnime.themes.includes(t));
                    const sharedStudios = sim.studios.filter((s) => selectedAnime.studios.includes(s));
                    const isOpen = expandedExplainId === sim.id;

                    return (
                      <div
                        key={sim.id}
                        className="rounded-2xl bg-[#14141C] border border-[#24242E] p-4 flex flex-col justify-between gap-4"
                      >
                        <div className="flex gap-4">
                          <div
                            onClick={() => navigateTo('details', sim.id)}
                            style={{ background: background(sim) }}
                            className="w-24 h-32 rounded-xl shrink-0 cursor-pointer p-2.5 flex flex-col justify-between border border-white/10"
                          >
                            <span className="text-[11px] font-bold text-white tabular-nums">★ {sim.score}</span>
                            <span className="text-[10px] text-white/80 line-clamp-2 font-semibold">{sim.originalTitle}</span>
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => navigateTo('details', sim.id)}
                                className="text-base font-bold text-[#F5F5F7] hover:text-[#FF4757] text-left truncate"
                              >
                                {sim.title}
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleWatchlist(sim.id)}
                                className="px-2.5 py-1 rounded-lg bg-[#101017] border border-[#24242E] hover:border-[#EF233C] text-xs font-medium shrink-0"
                              >
                                {library[sim.id] ? 'Saved' : '+ List'}
                              </button>
                            </div>
                            <p className="text-xs text-[#A1A1AA] mt-0.5 tabular-nums">
                              {sim.year} · {sim.type} · {sim.studios.join(', ')}
                            </p>
                            <p className="text-xs text-[#A1A1AA] mt-2 line-clamp-2">{sim.synopsis}</p>
                          </div>
                        </div>

                        {/* Explainability Toggle & Drawer */}
                        <div className="border-t border-[#24242E] pt-3">
                          <button
                            type="button"
                            onClick={() => setExpandedExplainId(isOpen ? null : sim.id)}
                            className="w-full flex items-center justify-between text-xs font-semibold text-[#FF4757]"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <Sparkles className="h-3.5 w-3.5" />
                              Why recommended?
                            </span>
                            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </button>

                          {isOpen && (
                            <div className="mt-3 rounded-xl bg-[#101017] border border-[#24242E] p-3 space-y-2.5 text-xs">
                              <div className="flex flex-wrap gap-1.5">
                                {sharedGenres.map((g) => (
                                  <span key={g} className="px-2 py-0.5 rounded bg-[#EF233C]/15 text-[#FF4757]">
                                    Shared Genre: {g}
                                  </span>
                                ))}
                                {sharedThemes.map((t) => (
                                  <span key={t} className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300">
                                    Shared Theme: {t}
                                  </span>
                                ))}
                                {sharedStudios.map((s) => (
                                  <span key={s} className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                                    Shared Studio: {s}
                                  </span>
                                ))}
                                {sharedGenres.length === 0 && sharedThemes.length === 0 && (
                                  <span className="px-2 py-0.5 rounded bg-purple-500/15 text-purple-300">
                                    384-d Semantic & Collaborative Neighbor
                                  </span>
                                )}
                              </div>

                              {/* Individual Model Contribution Bars */}
                              <div className="space-y-1.5 pt-1">
                                <span className="text-[11px] text-[#A1A1AA] block">
                                  Ensemble Model Signal Contributions (Sample Backend Weights)
                                </span>
                                {[
                                  { label: 'Hybrid V3 Fusion', val: sim.modelBreakdown.hybridV3, color: 'bg-[#EF233C]' },
                                  { label: 'Collaborative Filtering', val: sim.modelBreakdown.collaborative, color: 'bg-sky-400' },
                                  { label: 'Transformer Semantic', val: sim.modelBreakdown.transformer, color: 'bg-purple-400' },
                                  { label: 'TF-IDF + Metadata', val: sim.modelBreakdown.tfidf + sim.modelBreakdown.metadata, color: 'bg-emerald-400' },
                                ].map((bar) => (
                                  <div key={bar.label} className="flex items-center gap-2">
                                    <span className="w-36 text-[11px] text-[#A1A1AA] truncate">{bar.label}</span>
                                    <div className="flex-1 h-1.5 rounded-full bg-[#1C1C26] overflow-hidden">
                                      <div style={{ width: `${bar.val * 2.4}%` }} className={`h-full ${bar.color}`} />
                                    </div>
                                    <span className="w-8 text-right text-[11px] tabular-nums text-[#F5F5F7]">{bar.val}%</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </section>
          </div>
        )}

        {/* ===================================================================
            PAGE 4 — FOR YOU (PERSONALIZED DASHBOARD + COLD-START STATE)
           =================================================================== */}
        {activeRoute === 'for-you' && isAuthenticated && <LiveForYou key={token} token={token} username={userProfile.username} state={liveLibrary} onSelect={id=>navigate(`/anime/${id}`)} onExplore={()=>navigate('/explore')} onUnauthorized={logout}/>}

        {/* ===================================================================
            PAGE 5 — MY LIBRARY
           =================================================================== */}
        {activeRoute === 'library' && <LiveLibrary state={liveLibrary} onSelect={id=>navigate(`/anime/${id}`)} onExplore={()=>navigate('/explore')}/>}

        {/* ===================================================================
            PAGE 6 — RENIME AI (CONVERSATIONAL RAG ASSISTANT)
           =================================================================== */}
        {activeRoute === 'ai' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-22 pb-10">
            <div className="grid lg:grid-cols-12 gap-6 min-h-[78vh]">
              {/* Left Configuration & Starter Prompts Sidebar */}
              <aside className="lg:col-span-4 rounded-2xl bg-[#101017] border border-[#24242E] p-5 flex flex-col justify-between gap-5">
                <div className="space-y-5">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#EF233C] uppercase tracking-wider">
                        POST /ai/chat
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#A1A1AA]">
                        {ragOnline===null?'Checking AI…':ragOnline?'RAG ready':'RAG unavailable'}
                      </span>
                    </div>
                    <h1 className="text-2xl font-extrabold mt-1">RENIME AI</h1>
                    <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">
                      Grounded conversational discovery across 10,872 anime records. Citations and anime cards are retrieved directly from the catalog index.
                    </p>
                  </div>

                  {/* General vs Personalized Mode Toggle */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#F5F5F7] block">Assistant Mode</label>
                    <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#14141C] border border-[#24242E]">
                      <button
                        type="button"
                        onClick={() => setAiMode('general')}
                        className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                          aiMode === 'general' ? 'bg-[#EF233C] text-white' : 'text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        General Anime AI
                      </button>
                      <button
                        type="button"
                        onClick={() => isAuthenticated ? setAiMode('personalized') : navigate('/login')}
                        className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                          aiMode === 'personalized' ? 'bg-[#EF233C] text-white' : 'text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        Personalized AI
                      </button>
                    </div>
                  </div>

                  {/* Spoiler-Free Toggle */}
                  <div className="flex items-center justify-between rounded-xl bg-[#14141C] border border-[#24242E] p-3.5">
                    <div>
                      <span className="text-xs font-semibold text-[#F5F5F7] block">Spoiler-Free Guardrail</span>
                      <span className="text-[11px] text-[#A1A1AA]">Withhold major plot twists & endings</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={spoilerFree}
                      onClick={() => setSpoilerFree((s) => !s)}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
                        spoilerFree ? 'bg-[#22C55E]' : 'bg-[#24242E]'
                      }`}
                    >
                      <div
                        className={`h-5 w-5 rounded-full bg-white transition-transform ${
                          spoilerFree ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Suggested Starter Prompts */}
                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-[#F5F5F7] block">Suggested Prompts</span>
                    <div className="space-y-1.5">
                      {CHAT_STARTERS.map((s) => (
                        <button
                          key={s.label}
                          type="button"
                          onClick={() => {
                            if (s.mode === 'personalized' && !isAuthenticated) { navigate('/login'); return; }
                            setAiMode(s.mode);
                            handleSendChat(s.query,s.mode);
                          }}
                          className="w-full text-left p-2.5 rounded-xl bg-[#14141C] hover:bg-[#1B1B26] border border-[#24242E] hover:border-[#EF233C]/40 transition-colors"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-[#F5F5F7]">{s.label}</span>
                            <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#08080C] text-[#A1A1AA]">
                              {s.mode}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#A1A1AA] line-clamp-1 mt-0.5">{s.query}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Honest Session Memory Notice */}
                <div className="rounded-xl bg-[#08080C] border border-[#24242E] p-3 text-[11px] text-[#A1A1AA]">
                  Chat history is displayed locally. Each request is independent; the backend does not receive previous messages. Spoiler-free mode is best effort.
                </div>
              </aside>

              {/* Right Conversational Stream & Cited Anime Cards */}
              <div className="lg:col-span-8 rounded-2xl bg-[#101017] border border-[#24242E] flex flex-col overflow-hidden">
                {/* Chat Stream */}
                <div className="flex-1 p-4 sm:p-6 space-y-5 overflow-y-auto max-h-[64vh]">
                  {chatMessages.length===0&&<p className="text-gray-400 text-sm">Welcome to RENIME AI. Ask about an anime, compare titles, or switch to Personalized AI for your library.</p>}
                  {chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-2xl rounded-2xl p-4 ${
                          msg.role === 'user'
                            ? 'bg-[#EF233C] text-white'
                            : 'bg-[#14141C] border border-[#24242E] text-[#F5F5F7]'
                        }`}
                      >
                        {msg.role === 'user' ? (
                          <p className="text-sm">{msg.content}</p>
                        ) : (
                          <div>{renderFormattedMarkdown(msg.content)}</div>
                        )}

                        {/* Latency & Source Citations */}
                        {msg.role === 'assistant' && (
                          <div className="mt-3 pt-2.5 border-t border-[#24242E] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A1A1AA]">
                            <div className="flex flex-wrap gap-1.5">
                              {msg.citations?.map((c) => (
                                <span
                                  key={c}
                                  className="px-2 py-0.5 rounded bg-[#08080C] border border-[#24242E] text-[#A1A1AA]"
                                >
                                  {c}
                                </span>
                              ))}
                            </div>
                            {msg.latencyMs !== undefined && (
                              <span className="tabular-nums text-[#22C55E] font-medium">
                                {msg.latencyMs} ms
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Clickable Anime Source Cards Inside Recommendation Responses */}
                      {msg.role==='assistant' && !!msg.liveSources?.length && <div className="mt-3 grid sm:grid-cols-2 gap-3 w-full max-w-2xl">{msg.liveSources.map(anime=><article key={anime.anime_id} className="rounded-xl bg-[#14141C] border border-[#24242E] p-3"><button onClick={()=>navigate(`/anime/${anime.anime_id}`)} className="flex gap-3 items-center text-left w-full">{anime.poster_url&&<img src={anime.poster_url} alt={anime.title} className="w-12 h-16 rounded object-cover" loading="lazy"/>}<div><p className="font-bold text-sm">{anime.source_id&&`[${anime.source_id}] `}{anime.title}</p><p className="text-xs text-gray-400">★ {anime.score??'Unrated'} · {anime.year??'—'} · {anime.type??'Anime'}</p></div></button><LibraryControls id={anime.anime_id} state={liveLibrary} authenticated={isAuthenticated} onLogin={()=>navigate('/login',{state:{from:pathname}})}/></article>)}</div>}

                    </div>
                  ))}

                  {isAiThinking && (
                    <div className="flex items-center gap-2.5 text-xs text-[#A1A1AA] bg-[#14141C] border border-[#24242E] rounded-2xl px-4 py-3 w-fit">
                      <span className="h-2 w-2 rounded-full bg-[#EF233C] animate-ping" />
                      <span>Waiting for RENIME AI…</span>
                    </div>
                  )}
                  <div ref={chatBottomRef} />
                </div>

                {/* Input Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendChat();
                  }}
                  className="p-4 border-t border-[#24242E] bg-[#08080C]/80 flex gap-2.5"
                >
                  <input
                    value={chatInput}
                    maxLength={500}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={
                      aiMode === 'personalized'
                        ? 'Ask about your favorites, watch history, or personalized recommendations...'
                        : 'Ask RENIME AI to recommend, compare, or identify an anime...'
                    }
                    className="flex-1 rounded-xl bg-[#14141C] border border-[#24242E] focus:border-[#EF233C] px-4 py-3 text-sm text-[#F5F5F7] placeholder-[#A1A1AA] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isAiThinking || !chatInput.trim()}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#EF233C] hover:bg-[#FF4757] disabled:opacity-50 text-sm font-semibold text-white transition-colors"
                  >
                    <Send className="h-4 w-4" />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* ===================================================================
            PAGE 7 — AI INTELLIGENCE & EXPLAINABILITY
           =================================================================== */}
        {activeRoute === 'intelligence' && <LiveIntelligence baseUrl={API_BASE_URL} />}

        {/* ===================================================================
            PAGE 8 — USER PROFILE
           =================================================================== */}
        {activeRoute === 'profile' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 space-y-8">
            {!isAuthenticated ? (
              <div className="rounded-2xl bg-[#101017] border border-[#24242E] p-10 text-center space-y-4">
                <Lock className="h-10 w-10 text-[#EF233C] mx-auto" />
                <h1 className="text-2xl font-bold">Sign in to access your RENIME profile</h1>
                <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">
                  Authenticate via JWT to view your synchronized watchlist stats, rating distribution, and personalized model seeds.
                </p>
                <button
                  type="button"
                  onClick={() => navigateTo('login')}
                  className="px-6 py-3 rounded-xl bg-[#EF233C] text-sm font-semibold text-white"
                >
                  Go to Login
                </button>
              </div>
            ) : (
              <>
                {/* Account Header */}
                <div className="rounded-2xl bg-[#101017] border border-[#24242E] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-[#EF233C] to-[#7F1D1D] flex items-center justify-center text-2xl font-black uppercase text-white">
                      {userProfile.username.slice(0, 2)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h1 className="text-2xl font-extrabold">{userProfile.username}</h1>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#22C55E]/15 text-[#22C55E] text-xs font-medium">
                          JWT Active
                        </span>
                      </div>
                      <p className="text-xs text-[#A1A1AA] mt-0.5">
                        {userProfile.email} · {userProfile.role === 'admin' ? 'Administrator' : 'Member'} · Joined {userProfile.memberSince}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      notify('Signed out of RENIME session');
                      navigateTo('login');
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#14141C] hover:bg-[#EF233C]/20 border border-[#24242E] hover:border-[#EF233C] text-xs font-semibold text-[#F5F5F7]"
                  >
                    <LogOut className="h-4 w-4 text-[#EF233C]" />
                    <span>Logout</span>
                  </button>
                </div>

                {/* Actual Library Metrics (Zero fabricated watch hours or badges) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 tabular-nums">
                  {[
                    { label: 'Watchlist Total', val: userStats.total },
                    { label: 'Completed', val: userStats.completedCount },
                    { label: 'Watching', val: userStats.watchingCount },
                    { label: 'Favorites', val: userStats.favoritesCount },
                    { label: 'Rated Anime', val: userStats.ratedCount },
                    { label: 'Average Score', val: userStats.avgRating },
                  ].map((s) => (
                    <div key={s.label} className="rounded-xl bg-[#14141C] border border-[#24242E] p-4">
                      <span className="text-[11px] text-[#A1A1AA] block">{s.label}</span>
                      <span className="text-2xl font-extrabold text-[#F5F5F7] mt-1 block">{s.val}</span>
                    </div>
                  ))}
                </div>

                {/* Genre Distribution & Highest-Rated Anime */}
                <div className="grid md:grid-cols-2 gap-6">
                  <div className="rounded-2xl bg-[#101017] border border-[#24242E] p-6 space-y-4">
                    <h2 className="text-lg font-bold">Preferred Genre Distribution</h2>
                    {userStats.sortedGenres.length === 0 ? (
                      <p className="text-xs text-[#A1A1AA]">Add anime to your library to compute genre distribution.</p>
                    ) : (
                      <div className="space-y-3">
                        {userStats.sortedGenres.map(([genre, score]) => (
                          <div key={genre} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span>{genre}</span>
                              <span className="text-[#A1A1AA] tabular-nums">{score} weighted pts</span>
                            </div>
                            <div className="h-2 rounded-full bg-[#14141C] overflow-hidden">
                              <div style={{ width: `${Math.min(100, score * 16)}%` }} className="h-full bg-[#EF233C]" />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl bg-[#101017] border border-[#24242E] p-6 space-y-4">
                    <h2 className="text-lg font-bold">Your Highest-Rated Anime</h2>
                    <div className="space-y-2.5">
                      {userStats.highestRated.map(({ anime, entry }) => (
                        <button
                          key={anime.id}
                          type="button"
                          onClick={() => navigateTo('details', anime.id)}
                          className="w-full flex items-center justify-between p-3 rounded-xl bg-[#14141C] hover:border-[#EF233C]/50 border border-[#24242E] text-left"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[#F5F5F7]">{anime.title}</p>
                            <p className="text-xs text-[#A1A1AA]">{entry.status}</p>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-[#EF233C]/15 text-[#FF4757] text-xs font-bold tabular-nums">
                            {entry.userRating} / 10
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ===================================================================
            PAGE 9 — LOGIN & REGISTRATION
           =================================================================== */}
        {activeRoute === 'login' && (
          <div className="relative min-h-[88vh] flex items-center justify-center pt-20 pb-12 px-4 overflow-hidden">
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(239,35,60,0.22),transparent_50%),radial-gradient(circle_at_75%_75%,rgba(56,189,248,0.12),transparent_50%)]"
            />

            <div className="relative z-10 w-full max-w-md rounded-3xl bg-[#101017]/95 backdrop-blur-xl border border-[#24242E] p-7 sm:p-8 shadow-2xl space-y-6">
              <div className="text-center space-y-1.5">
                <div className="h-10 w-10 rounded-xl bg-[#EF233C] mx-auto flex items-center justify-center font-black text-white text-lg">
                  R
                </div>
                <h1 className="text-2xl font-extrabold">
                  {authTab === 'login' ? 'Sign in to RENIME 2.0' : 'Create RENIME Account'}
                </h1>
                <p className="text-xs text-[#A1A1AA]">
                  Sign in to your RENIME account. Library and AI integration are still in preview.
                </p>
              </div>

              {/* Login / Register Switcher */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#14141C] border border-[#24242E]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setAuthError(null);
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold ${
                    authTab === 'login' ? 'bg-[#EF233C] text-white' : 'text-[#A1A1AA]'
                  }`}
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setAuthError(null);
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold ${
                    authTab === 'register' ? 'bg-[#EF233C] text-white' : 'text-[#A1A1AA]'
                  }`}
                >
                  Register
                </button>
              </div>

              {authError && (
                <div className="rounded-xl bg-[#EF233C]/15 border border-[#EF233C]/40 px-3.5 py-2.5 text-xs text-[#FF4757] flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault(); setAuthError(null); setAuthLoading(true);
                  try {
                    const body = authTab === 'register' ? {username:authUsername.trim(),email:authEmail.trim(),password:authPassword} : {email:authEmail.trim(),password:authPassword};
                    const r = await fetch(`${API_BASE_URL}/users/${authTab}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
                    const data = await r.json();
                    if (!r.ok) throw new Error(typeof data.detail === 'string' ? data.detail : Array.isArray(data.detail) ? data.detail.map((x: {msg:string})=>x.msg).join('; ') : 'Authentication failed.');
                    if (!data.access_token) throw new Error('Missing access token');
                    sessionStorage.setItem('renime_access_token',data.access_token); localStorage.removeItem('renime_access_token'); localStorage.removeItem('renime_user');
                    setAuthReady(false); setToken(data.access_token); setAuthPassword(''); setLibrary({});
                    const from = location.state?.from;
                    navigate(['/for-you','/library','/profile','/admin'].includes(from) ? from : '/profile',{replace:true});
                  } catch (err) {setAuthError(err instanceof Error ? err.message : 'Unable to connect to backend');}
                  finally {setAuthLoading(false);}
                }}
                className="space-y-4"
              >
                {authTab === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Username</label>
                    <input
                      value={authUsername}
                      onChange={(e) => setAuthUsername(e.target.value)}
                      required
                      className="w-full rounded-xl bg-[#14141C] border border-[#24242E] focus:border-[#EF233C] px-3.5 py-2.5 text-sm text-[#F5F5F7] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Email</label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-[#A1A1AA] absolute left-3.5 top-3" />
                    <input
                      type="email"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      required
                      className="w-full rounded-xl bg-[#14141C] border border-[#24242E] focus:border-[#EF233C] pl-10 pr-3.5 py-2.5 text-sm text-[#F5F5F7] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Password</label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      required
                      className="w-full rounded-xl bg-[#14141C] border border-[#24242E] focus:border-[#EF233C] px-3.5 py-2.5 pr-10 text-sm text-[#F5F5F7] focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label="Toggle password visibility"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-2.5 text-[#A1A1AA] hover:text-white"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-3 rounded-xl bg-[#EF233C] hover:bg-[#FF4757] text-sm font-semibold text-white transition-colors disabled:opacity-50"
                >
                  {authLoading
                    ? 'Verifying JWT Credentials...'
                    : authTab === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ===================================================================
            PAGE 10 — ABOUT RENIME
           =================================================================== */}
        {activeRoute === 'about' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 space-y-10">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EF233C]/15 border border-[#EF233C]/40 text-xs font-semibold text-[#FF4757]">
                Your Anime Universe. Reimagined.
              </span>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight">About RENIME 2.0</h1>
              <p className="text-base text-[#A1A1AA] leading-relaxed max-w-3xl">
                RENIME 2.0 is an AI-native anime discovery, explainable recommendation, and retrieval-augmented conversational intelligence platform built to solve semantic search blind spots and opaque black-box recommendations across massive anime catalogs.
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="rounded-2xl bg-[#101017] border border-[#24242E] p-6 space-y-3">
                <h2 className="text-lg font-bold">Core Engineering Problems Solved</h2>
                <ul className="space-y-2 text-xs text-[#A1A1AA] leading-relaxed">
                  <li>
                    <strong className="text-[#F5F5F7]">1. Semantic Intent Gap:</strong> Traditional keyword search fails when users describe plot mechanics or tone. RENIME fuses lexical TF-IDF with 384-d Sentence Transformer embeddings and cross-encoder reranking.
                  </li>
                  <li>
                    <strong className="text-[#F5F5F7]">2. Popularity Bias vs. Relevance:</strong> Popularity-aware Hybrid V3 blends 128-d collaborative filtering (trained on 3.83M ratings) with content and metadata signals, reaching 0.21566 NDCG@10.
                  </li>
                  <li>
                    <strong className="text-[#F5F5F7]">3. Hallucination-Free AI Assistant:</strong> RAG pipelines ground Groq LLM responses in verified PostgreSQL + pgvector records with explicit source cards.
                  </li>
                </ul>
              </div>

              <div className="rounded-2xl bg-[#101017] border border-[#24242E] p-6 space-y-3">
                <h2 className="text-lg font-bold">Full Production Stack</h2>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'React 19',
                    'TypeScript',
                    'Vite',
                    'Tailwind CSS v4',
                    'Motion',
                    'GSAP',
                    'Lenis',
                    'TanStack Query',
                    'Zustand',
                    'Recharts',
                    'FastAPI',
                    'PostgreSQL',
                    'pgvector',
                    'PyTorch',
                    'Scikit-learn',
                    'Sentence Transformers',
                    'Groq LLM API',
                    'JWT Auth',
                  ].map((tech) => (
                    <span
                      key={tech}
                      className="px-2.5 py-1 rounded-lg bg-[#14141C] border border-[#24242E] text-xs text-[#F5F5F7]"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Project Links & Developer Placeholders */}
            <div className="rounded-2xl bg-[#101017] border border-[#24242E] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold">Repository & Engineering Credits</h3>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Lead ML & Full-Stack Engineer · [Developer Name Placeholder] · Open-Source Portfolio Release
                </p>
              </div>
              <div className="flex gap-3">
                <a
                  href="#github-placeholder"
                  onClick={(e) => {
                    e.preventDefault();
                    notify('GitHub repository link placeholder');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#14141C] border border-[#24242E] hover:border-[#EF233C] text-xs font-semibold text-[#F5F5F7]"
                >
                  <GitBranch className="h-4 w-4 text-[#EF233C]" />
                  <span>GitHub Repository</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* =====================================================================
          PREMIUM FOOTER
         ===================================================================== */}
      <footer className="border-t border-[#24242E] bg-[#08080C] mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-6 w-6 rounded bg-[#EF233C] flex items-center justify-center text-xs font-black text-white">
                R
              </span>
              <span className="font-extrabold tracking-tight text-base">RENIME 2.0</span>
            </div>
            <p className="text-xs text-[#A1A1AA] mt-1">
              Your Anime Universe. Reimagined. · AI Discovery, Hybrid Ranking & RAG Intelligence Platform.
            </p>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-[#A1A1AA]">
            {(['home', 'explore', 'for-you', 'library', 'ai', 'intelligence', 'about'] as PageRoute[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => navigateTo(r)}
                className="hover:text-[#F5F5F7] capitalize"
              >
                {r.replace('-', ' ')}
              </button>
            ))}
          </div>
        </div>
      </footer>

      {/* REFERENCE 1 INSPIRED: Desktop Floating Glass Quick-Dock Pill */}
      <aside
        aria-label="Floating Quick Navigation Dock"
        className="hidden xl:flex fixed left-4 top-1/2 -translate-y-1/2 z-40 flex-col gap-2 p-2 rounded-full bg-[#101017]/80 backdrop-blur-2xl border border-white/10 shadow-2xl"
      >
        {[
          { id: 'home' as PageRoute, label: 'Home', icon: <Sparkles className="h-4 w-4" /> },
          { id: 'explore' as PageRoute, label: 'Explore', icon: <Compass className="h-4 w-4" /> },
          { id: 'for-you' as PageRoute, label: 'For You', icon: <Brain className="h-4 w-4" /> },
          { id: 'library' as PageRoute, label: 'Library', icon: <BookMarked className="h-4 w-4" /> },
          { id: 'ai' as PageRoute, label: 'RENIME AI', icon: <MessageSquare className="h-4 w-4" /> },
          { id: 'intelligence' as PageRoute, label: 'Intelligence', icon: <Cpu className="h-4 w-4" /> },
        ].map((dockItem) => {
          const isCurrent = activeRoute === dockItem.id;
          return (
            <button
              key={dockItem.id}
              type="button"
              title={dockItem.label}
              aria-label={dockItem.label}
              onClick={() => navigateTo(dockItem.id)}
              className={`h-10 w-10 rounded-full flex items-center justify-center transition-all ${
                isCurrent
                  ? 'bg-[#EF233C] text-white shadow-lg shadow-[#EF233C]/30'
                  : 'text-[#A1A1AA] hover:text-white hover:bg-white/10'
              }`}
            >
              {dockItem.icon}
            </button>
          );
        })}
      </aside>

      {/* =====================================================================
          MOBILE BOTTOM NAVIGATION BAR (Touch-Optimized)
         ===================================================================== */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#08080C]/95 backdrop-blur-xl border-t border-[#24242E] px-2 py-1.5"
      >
        <div className="grid grid-cols-5 gap-1">
          {navItems
            .filter((item) => item.mobilePrimary)
            .map((item) => {
              const active = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`flex flex-col items-center justify-center py-2 rounded-xl text-[11px] font-medium transition-colors ${
                    active ? 'text-[#EF233C] bg-[#14141C]' : 'text-[#A1A1AA]'
                  }`}
                >
                  {item.icon}
                  <span className="mt-1">{item.label}</span>
                </button>
              );
            })}
        </div>
      </nav>
    </div>
  );
}