/**
 * MultipleDarkNews — Dynamic Custom Sitemap Registry Store
 * Tracks newly added posts, articles, tools, and custom books so /sitemap.xml updates automatically.
 */

export interface CustomSitemapItem {
  id: string;
  path: string;
  name: string;
  category?: string;
  changefreq: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  priority: string;
  lastmod: string;
}

const CUSTOM_SITEMAP_STORAGE_KEY = 'mdn_custom_sitemap_entries_v1';

export function normalizeSitemapPath(rawPath: string): string {
  let clean = String(rawPath || '').trim();
  if (!clean) return '/';
  try {
    if (clean.startsWith('http://') || clean.startsWith('https://')) {
      clean = new URL(clean).pathname;
    }
  } catch {
    // keep raw
  }
  if (!clean.startsWith('/')) clean = `/${clean}`;
  clean = clean.replace(/\/+$/, '') || '/';
  return clean;
}

export function getLocalCustomSitemapItems(): CustomSitemapItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_SITEMAP_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalCustomSitemapItems(items: CustomSitemapItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CUSTOM_SITEMAP_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function upsertLocalCustomSitemapItem(item: Omit<CustomSitemapItem, 'id' | 'lastmod'> & { id?: string; lastmod?: string }): CustomSitemapItem[] {
  const path = normalizeSitemapPath(item.path);
  const existing = getLocalCustomSitemapItems();
  const entry: CustomSitemapItem = {
    id: item.id || `sm_${Date.now().toString(36)}`,
    path,
    name: item.name.trim() || path,
    category: item.category?.trim() || 'post',
    changefreq: item.changefreq || 'weekly',
    priority: item.priority || '0.85',
    lastmod: item.lastmod || new Date().toISOString().split('T')[0],
  };

  const idx = existing.findIndex((e) => e.path === path || e.id === entry.id);
  const next = idx >= 0 ? existing.map((e, i) => (i === idx ? entry : e)) : [entry, ...existing];
  saveLocalCustomSitemapItems(next);
  return next;
}

export function removeLocalCustomSitemapItem(idOrPath: string): CustomSitemapItem[] {
  const existing = getLocalCustomSitemapItems();
  const norm = normalizeSitemapPath(idOrPath);
  const next = existing.filter((e) => e.id !== idOrPath && e.path !== norm);
  saveLocalCustomSitemapItems(next);
  return next;
}
