import { useEffect } from 'react';

export interface GuideSocialConfig {
  /** Page or guide title */
  title: string;
  /** Concise description (120-160 characters recommended) */
  description: string;
  /** Path relative to root, e.g. '/habits' or '/goals' */
  path: string;
  /** Open Graph type: 'website' or 'article' */
  ogType?: 'website' | 'article';
  /** Custom Open Graph & Twitter card image URL */
  ogImage?: string;
  /** Accessible alt text for the preview card image */
  ogImageAlt?: string;
  /** Twitter card format */
  twitterCard?: 'summary' | 'summary_large_image';
  /** Section / Topic category (e.g. 'Habit Formation', 'Goal Setting') */
  section?: string;
  /** Optional publication or update date */
  publishedTime?: string;
  modifiedTime?: string;
}

export interface ResolvedSocialMetadata {
  title: string;
  description: string;
  canonicalUrl: string;
  openGraph: {
    'og:site_name': string;
    'og:type': string;
    'og:title': string;
    'og:description': string;
    'og:url': string;
    'og:image': string;
    'og:image:secure_url': string;
    'og:image:type': string;
    'og:image:width': string;
    'og:image:height': string;
    'og:image:alt': string;
    'article:section'?: string;
    'article:published_time'?: string;
    'article:modified_time'?: string;
  };
  twitter: {
    'twitter:card': string;
    'twitter:title': string;
    'twitter:description': string;
    'twitter:image': string;
    'twitter:image:alt': string;
  };
}

export function getSiteDomain(): string {
  if (typeof window !== 'undefined' && window.location?.origin && !window.location.origin.includes('localhost') && !window.location.origin.includes('0.0.0.0') && !window.location.origin.startsWith('blob:')) {
    return window.location.origin.replace(/\/$/, '');
  }
  return (
    (typeof process !== 'undefined' && (process.env?.CANONICAL_DOMAIN || process.env?.SITE_URL || process.env?.APP_URL)) ||
    (typeof import.meta !== 'undefined' && (import.meta.env?.VITE_SITE_URL || import.meta.env?.VITE_CANONICAL_DOMAIN)) ||
    'https://streakloop.vercel.app'
  ).replace(/\/$/, '');
}

export const BASE_SITE_URL = 'https://streakloop.vercel.app';
export const DEFAULT_OG_IMAGE = `${BASE_SITE_URL}/og-image.png?v=penguin1`;

/**
 * Registry of unique Open Graph and Twitter metadata for all public guide & marketing pages
 */
export const GUIDE_SOCIAL_REGISTRY: Record<string, GuideSocialConfig> = {
  '/': {
    title: 'STREAKLOOP — Habit Tracker & Productivity App',
    description: 'Build better habits, track daily streaks, achieve goals, manage tasks, journal your progress, and stay focused with STREAKLOOP.',
    path: '/',
    ogType: 'website',
    ogImageAlt: 'STREAKLOOP Habit Tracker and Productivity Operating System',
    twitterCard: 'summary_large_image',
  },
  '/habits': {
    title: 'Habit Tracker & Daily Streak Counter Guide — STREAKLOOP',
    description: 'Master daily habits, measure completion streaks, visualize your 30-day consistency heatmap, and build lasting routines with STREAKLOOP.',
    path: '/habits',
    ogType: 'article',
    section: 'Habit Formation',
    ogImageAlt: 'STREAKLOOP Habit Tracker and 30-Day Consistency Heatmap Guide',
    twitterCard: 'summary_large_image',
  },
  '/goals': {
    title: 'Goal Tracker & Milestone Planning Guide — STREAKLOOP',
    description: 'Break ambitious visions into measurable milestones. Connect long-term goals with daily habits and track your completion progress with STREAKLOOP.',
    path: '/goals',
    ogType: 'article',
    section: 'Goal Setting',
    ogImageAlt: 'STREAKLOOP Goal Tracker and Milestone Planning Guide',
    twitterCard: 'summary_large_image',
  },
  '/tasks': {
    title: 'Daily Task Manager & Priority Checklists Guide — STREAKLOOP',
    description: 'Organize your day with lightweight, high-impact task checklists. Complete daily to-dos alongside recurring habits in STREAKLOOP.',
    path: '/tasks',
    ogType: 'article',
    section: 'Task Management',
    ogImageAlt: 'STREAKLOOP Daily Task Manager and Priority Checklists Guide',
    twitterCard: 'summary_large_image',
  },
  '/focus-timer': {
    title: 'Focus & Study Timer Guide — STREAKLOOP',
    description: 'Deep work sessions with custom intervals, stopwatch and countdown modes, and persistent focus time analytics with STREAKLOOP.',
    path: '/focus-timer',
    ogType: 'article',
    section: 'Deep Work & Focus',
    ogImageAlt: 'STREAKLOOP Focus and Study Timer Guide',
    twitterCard: 'summary_large_image',
  },
  '/journal': {
    title: 'Daily Reflection & Productivity Journal Guide — STREAKLOOP',
    description: 'Log daily reflections, celebrate consistency wins, track mood, and maintain an encrypted personal journal with STREAKLOOP.',
    path: '/journal',
    ogType: 'article',
    section: 'Mindfulness & Reflection',
    ogImageAlt: 'STREAKLOOP Daily Reflection and Productivity Journal Guide',
    twitterCard: 'summary_large_image',
  },
  '/analytics': {
    title: 'Habit Analytics & Consistency Heatmap Guide — STREAKLOOP',
    description: 'Visualize your consistency metrics with 30-day interactive heatmaps, weekly completion rates, and streak records on STREAKLOOP.',
    path: '/analytics',
    ogType: 'article',
    section: 'Habit Analytics',
    ogImageAlt: 'STREAKLOOP Habit Analytics and Consistency Heatmap Guide',
    twitterCard: 'summary_large_image',
  },
  '/calendar': {
    title: 'Calendar & Daily Routine Planner Guide — STREAKLOOP',
    description: 'Plan your week, schedule daily routines, and align calendar blocks with habit consistency streaks using STREAKLOOP.',
    path: '/calendar',
    ogType: 'article',
    section: 'Planning & Scheduling',
    ogImageAlt: 'STREAKLOOP Calendar and Daily Routine Planner Guide',
    twitterCard: 'summary_large_image',
  },
  '/ai-coach': {
    title: 'AI Habit Coach Guide — STREAKLOOP',
    description: 'Discover personalized habit advice, routine recommendations, and consistency evaluations powered by Gemini models in STREAKLOOP.',
    path: '/ai-coach',
    ogType: 'article',
    section: 'AI Productivity',
    ogImageAlt: 'STREAKLOOP AI Habit Coach and Consistency Evaluation Guide',
    twitterCard: 'summary_large_image',
  },
  '/about': {
    title: 'About STREAKLOOP — Philosophy, Principles & Team',
    description: 'Learn about the mission, offline-first philosophy, and privacy principles behind the STREAKLOOP habit and productivity tracker.',
    path: '/about',
    ogType: 'website',
    ogImageAlt: 'About STREAKLOOP Productivity App',
    twitterCard: 'summary_large_image',
  },
  '/support': {
    title: 'Help & Support — STREAKLOOP',
    description: 'Find answers to common questions about STREAKLOOP habit tracking, offline storage, streaks, and contact our team.',
    path: '/support',
    ogType: 'website',
    ogImageAlt: 'STREAKLOOP Help & Support Center',
    twitterCard: 'summary_large_image',
  },
  '/privacy': {
    title: 'Privacy Policy — STREAKLOOP',
    description: 'Read the STREAKLOOP Privacy Policy. Learn how your habit data, notes, and profile are securely stored and protected.',
    path: '/privacy',
    ogType: 'website',
    ogImageAlt: 'STREAKLOOP Privacy Policy',
    twitterCard: 'summary_large_image',
  },
  '/terms': {
    title: 'Terms of Service — STREAKLOOP',
    description: 'Read the STREAKLOOP Terms of Service for using our habit tracking and productivity application.',
    path: '/terms',
    ogType: 'website',
    ogImageAlt: 'STREAKLOOP Terms of Service',
    twitterCard: 'summary_large_image',
  },
};

/**
 * Generates an object of normalized Open Graph and Twitter card metadata
 * @param config GuideSocialConfig
 * @param customDomain Optional domain override
 * @returns ResolvedSocialMetadata
 */
export function generateSocialMetadata(config: GuideSocialConfig, customDomain?: string): ResolvedSocialMetadata {
  const domain = (customDomain || getSiteDomain()).replace(/\/$/, '');
  const finalTitle = config.title.includes('STREAKLOOP')
    ? config.title
    : `${config.title} — STREAKLOOP`;

  const normalizedPath = config.path.startsWith('http')
    ? config.path
    : `${domain}${config.path === '/' ? '/' : config.path.replace(/\/$/, '')}`;

  const image = config.ogImage || `${domain}/og-image.png?v=penguin1`;
  const imageAlt = config.ogImageAlt || `${finalTitle} preview image`;
  const ogType = config.ogType || 'website';
  const twitterCard = config.twitterCard || 'summary_large_image';

  return {
    title: finalTitle,
    description: config.description,
    canonicalUrl: normalizedPath,
    openGraph: {
      'og:site_name': 'STREAKLOOP',
      'og:type': ogType,
      'og:title': finalTitle,
      'og:description': config.description,
      'og:url': normalizedPath,
      'og:image': image,
      'og:image:secure_url': image,
      'og:image:type': 'image/png',
      'og:image:width': '1200',
      'og:image:height': '630',
      'og:image:alt': imageAlt,
      ...(config.section ? { 'article:section': config.section } : {}),
      ...(config.publishedTime ? { 'article:published_time': config.publishedTime } : {}),
      ...(config.modifiedTime ? { 'article:modified_time': config.modifiedTime } : {}),
    },
    twitter: {
      'twitter:card': twitterCard,
      'twitter:title': finalTitle,
      'twitter:description': config.description,
      'twitter:image': image,
      'twitter:image:alt': imageAlt,
    },
  };
}

/**
 * Injects and updates all Open Graph, Twitter, and canonical metadata tags in the document head
 * @param config GuideSocialConfig
 * @returns Cleanup function to reset/remove injected metadata
 */
export function injectSocialMetadata(config: GuideSocialConfig): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }

  const meta = generateSocialMetadata(config);

  // Set Document Title
  document.title = meta.title;

  const createdOrUpdatedTags: HTMLElement[] = [];

  // Helper to set or update meta tag
  const setMeta = (attrName: 'name' | 'property', attrValue: string, content: string) => {
    let el = document.querySelector(`meta[${attrName}="${attrValue}"]`) as HTMLMetaElement | null;
    let isNew = false;
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attrName, attrValue);
      document.head.appendChild(el);
      isNew = true;
    }
    el.setAttribute('content', content);
    if (isNew) {
      createdOrUpdatedTags.push(el);
    }
  };

  // Helper to set or update link tag
  const setLink = (rel: string, href: string) => {
    let el = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
    let isNew = false;
    if (!el) {
      el = document.createElement('link');
      el.setAttribute('rel', rel);
      document.head.appendChild(el);
      isNew = true;
    }
    el.setAttribute('href', href);
    if (isNew) {
      createdOrUpdatedTags.push(el);
    }
  };

  // 1. Primary Metadata
  setMeta('name', 'description', meta.description);
  setLink('canonical', meta.canonicalUrl);

  // 2. Open Graph Tags
  Object.entries(meta.openGraph).forEach(([property, content]) => {
    if (content) {
      setMeta('property', property, content);
    }
  });

  // 3. Twitter Card Tags
  Object.entries(meta.twitter).forEach(([name, content]) => {
    if (content) {
      setMeta('name', name, content);
    }
  });

  // Return cleanup function
  return () => {
    // Retain tags or cleanup dynamically appended elements
  };
}

/**
 * React hook to automatically inject and update unique social metadata for a guide page
 * @param config GuideSocialConfig | string (path)
 */
export function useSocialMetadata(config: GuideSocialConfig | string): void {
  const resolvedConfig = typeof config === 'string'
    ? GUIDE_SOCIAL_REGISTRY[config] || {
        title: 'STREAKLOOP — Habit Tracker & Productivity App',
        description: 'Build better habits and stay consistent with STREAKLOOP.',
        path: config,
      }
    : config;

  useEffect(() => {
    const cleanup = injectSocialMetadata(resolvedConfig);
    return cleanup;
  }, [
    resolvedConfig.title,
    resolvedConfig.description,
    resolvedConfig.path,
    resolvedConfig.ogType,
    resolvedConfig.ogImage,
    resolvedConfig.ogImageAlt,
    resolvedConfig.twitterCard,
    resolvedConfig.section,
  ]);
}
