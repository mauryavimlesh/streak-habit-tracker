#!/usr/bin/env node
/**
 * STREAKLOOP Static SEO Prerenderer
 *
 * Runs after `vite build` to generate individual static HTML entry points
 * for each public route (e.g. dist/habits/index.html, dist/goals/index.html).
 * This guarantees that when Vercel, CDNs, or search engine crawlers fetch
 * any public URL, they receive an exact self-referencing canonical URL,
 * unique title, meta description, Open Graph tags, Twitter card, and Schema JSON-LD
 * without relying on client-side JS rendering.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GUIDE_SOCIAL_REGISTRY, generateSocialMetadata } from '../src/lib/seo/socialMetadata.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const DOMAIN = (process.env.CANONICAL_DOMAIN || process.env.SITE_URL || 'https://streakloop.vercel.app').replace(/\/$/, '');

// Specific structured schemas for individual guide pages
const BREADCRUMB_MAP = {
  '/habits': { name: 'Habit Tracker', item: `${DOMAIN}/habits` },
  '/goals': { name: 'Goal Tracker', item: `${DOMAIN}/goals` },
  '/tasks': { name: 'Task Manager', item: `${DOMAIN}/tasks` },
  '/focus-timer': { name: 'Focus Timer', item: `${DOMAIN}/focus-timer` },
  '/journal': { name: 'Productivity Journal', item: `${DOMAIN}/journal` },
  '/analytics': { name: 'Productivity Analytics', item: `${DOMAIN}/analytics` },
  '/calendar': { name: 'Calendar & Routine Planner', item: `${DOMAIN}/calendar` },
  '/ai-coach': { name: 'AI Habit Coach', item: `${DOMAIN}/ai-coach` },
  '/about': { name: 'About STREAKLOOP', item: `${DOMAIN}/about` },
  '/support': { name: 'Help & Support', item: `${DOMAIN}/support` },
  '/privacy': { name: 'Privacy Policy', item: `${DOMAIN}/privacy` },
  '/terms': { name: 'Terms of Service', item: `${DOMAIN}/terms` },
};

export function prerenderPublicRoutes() {
  const indexHtmlPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    console.error('Error: dist/index.html not found. Run vite build before prerendering.');
    process.exit(1);
  }

  const baseHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
  const results = [];

  console.log('='.repeat(70));
  console.log('  STREAKLOOP Static SEO Prerenderer');
  console.log(`  Target Domain: ${DOMAIN}`);
  console.log('='.repeat(70));

  for (const [route, config] of Object.entries(GUIDE_SOCIAL_REGISTRY)) {
    const meta = generateSocialMetadata(config, DOMAIN);
    let html = baseHtml;

    // 1. Replace <title>
    html = html.replace(/<title>[^<]*<\/title>/i, `<title>${meta.title}</title>`);

    // 2. Replace <meta name="description">
    html = html.replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${meta.description}" />`
    );

    // 3. Replace <link rel="canonical">
    html = html.replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${meta.canonicalUrl}" />`
    );

    // 4. Replace Open Graph Tags
    html = html.replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${meta.canonicalUrl}" />`
    );
    html = html.replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${meta.title}" />`
    );
    html = html.replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${meta.description}" />`
    );
    html = html.replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${meta.openGraph['og:image']}" />`
    );
    html = html.replace(
      /<meta\s+property="og:image:secure_url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image:secure_url" content="${meta.openGraph['og:image:secure_url']}" />`
    );
    html = html.replace(
      /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image:alt" content="${meta.openGraph['og:image:alt']}" />`
    );

    // 5. Replace Twitter Tags
    html = html.replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${meta.title}" />`
    );
    html = html.replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${meta.description}" />`
    );
    html = html.replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${meta.twitter['twitter:image']}" />`
    );

    // 6. Structured Data
    if (route !== '/') {
      const breadcrumb = BREADCRUMB_MAP[route];
      const pageSchema = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'WebPage',
            '@id': `${meta.canonicalUrl}#webpage`,
            url: meta.canonicalUrl,
            name: meta.title,
            description: meta.description,
            isPartOf: {
              '@type': 'WebSite',
              '@id': `${DOMAIN}/#website`,
              name: 'STREAKLOOP',
              url: `${DOMAIN}/`,
            },
          },
          ...(breadcrumb
            ? [
                {
                  '@type': 'BreadcrumbList',
                  '@id': `${meta.canonicalUrl}#breadcrumb`,
                  itemListElement: [
                    {
                      '@type': 'ListItem',
                      position: 1,
                      name: 'Home',
                      item: `${DOMAIN}/`,
                    },
                    {
                      '@type': 'ListItem',
                      position: 2,
                      name: breadcrumb.name,
                      item: breadcrumb.item,
                    },
                  ],
                },
              ]
            : []),
        ],
      };

      // Replace JSON-LD in head
      html = html.replace(
        /<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
        `<script type="application/ld+json">\n${JSON.stringify(pageSchema, null, 2)}\n    </script>`
      );
    }

    // Determine target file
    let targetPath;
    if (route === '/') {
      targetPath = indexHtmlPath;
    } else {
      const routeDir = path.join(distDir, route.replace(/^\//, ''));
      if (!fs.existsSync(routeDir)) {
        fs.mkdirSync(routeDir, { recursive: true });
      }
      targetPath = path.join(routeDir, 'index.html');
    }

    fs.writeFileSync(targetPath, html, 'utf-8');
    results.push({
      route,
      canonical: meta.canonicalUrl,
      title: meta.title,
      file: path.relative(rootDir, targetPath),
    });
  }

  console.table(results);
  console.log(`\n✔ Successfully prerendered ${results.length} public SEO routes with self-referencing canonicals!\n`);
}

// Run immediately if executed via CLI
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  prerenderPublicRoutes();
}
