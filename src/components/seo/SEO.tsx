import { useEffect } from 'react';
import {
  injectSocialMetadata,
  GuideSocialConfig,
  getSiteDomain,
  DEFAULT_OG_IMAGE,
} from '../../lib/seo/socialMetadata';

export interface SEOProps {
  title?: string;
  description?: string;
  canonical?: string;
  path?: string;
  noindex?: boolean;
  ogType?: 'website' | 'article';
  ogImage?: string;
  ogImageAlt?: string;
  twitterCard?: 'summary' | 'summary_large_image';
  section?: string;
  schema?: Record<string, any> | Record<string, any>[];
  socialConfig?: GuideSocialConfig;
}

const DEFAULT_TITLE = 'STREAKLOOP — Habit Tracker & Productivity App';
const DEFAULT_DESC =
  'Build better habits, track your streaks, manage goals and tasks, journal your progress, and stay focused with STREAKLOOP.';
export const BASE_CANONICAL_DOMAIN = 'https://streakloop.vercel.app';

export function formatCanonicalUrl(pathOrUrl?: string): string {
  if (!pathOrUrl) {
    return `${BASE_CANONICAL_DOMAIN}/`;
  }
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    return pathOrUrl;
  }
  const cleanPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return cleanPath === '/'
    ? `${BASE_CANONICAL_DOMAIN}/`
    : `${BASE_CANONICAL_DOMAIN}${cleanPath.replace(/\/$/, '')}`;
}

export function SEO({
  title,
  description = DEFAULT_DESC,
  canonical,
  path,
  noindex = false,
  ogType = 'website',
  ogImage = DEFAULT_OG_IMAGE,
  ogImageAlt,
  twitterCard = 'summary_large_image',
  section,
  schema,
  socialConfig,
}: SEOProps) {
  useEffect(() => {
    // 1. Robots meta
    const setMeta = (attrName: 'name' | 'property', attrValue: string, content: string) => {
      let el = document.querySelector(`meta[${attrName}="${attrValue}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, attrValue);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    if (noindex) {
      setMeta('name', 'robots', 'noindex, nofollow');
      const finalTitle = title
        ? (title.includes('STREAKLOOP') ? title : `${title} — STREAKLOOP`)
        : DEFAULT_TITLE;
      document.title = finalTitle;

      // Remove any canonical link when page is private/noindex to avoid false canonical signals
      const canonicalEl = document.querySelector('link[rel="canonical"]');
      if (canonicalEl) {
        canonicalEl.remove();
      }
    } else {
      setMeta(
        'name',
        'robots',
        'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1'
      );

      // Determine path and canonical URL dynamically
      const targetPath = path || socialConfig?.path || (typeof window !== 'undefined' ? window.location.pathname : '/');
      const finalCanonical = canonical || formatCanonicalUrl(targetPath);

      const baseConfig: GuideSocialConfig = socialConfig || {
        title: title || DEFAULT_TITLE,
        description,
        path: finalCanonical,
        ogType,
        ogImage,
        ogImageAlt,
        twitterCard,
        section,
      };

      const resolvedConfig: GuideSocialConfig = {
        ...baseConfig,
        ...(title ? { title } : {}),
        ...(description && description !== DEFAULT_DESC ? { description } : {}),
        path: finalCanonical,
      };

      // Injects all Open Graph, Twitter, and canonical tags
      injectSocialMetadata(resolvedConfig);
    }

    // 2. Dynamic Schema.org JSON-LD
    const scriptId = 'page-json-ld';
    let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (schema) {
      if (!scriptEl) {
        scriptEl = document.createElement('script');
        scriptEl.id = scriptId;
        scriptEl.type = 'application/ld+json';
        document.head.appendChild(scriptEl);
      }
      scriptEl.textContent = JSON.stringify(schema);
    } else if (scriptEl) {
      scriptEl.remove();
    }
  }, [
    title,
    description,
    canonical,
    path,
    noindex,
    ogType,
    ogImage,
    ogImageAlt,
    twitterCard,
    section,
    schema,
    socialConfig,
  ]);

  return null;
}

