import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

// Only public, server-rendered pages. The app itself (dashboard, log, etc.)
// is personal and marked noindex in its layout.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/privacy`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/terms`, changeFrequency: 'yearly', priority: 0.3 },
  ];
}
