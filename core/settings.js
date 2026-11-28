export const DEFAULT_SETTINGS = Object.freeze({
  mode: 'both', position: 'right', smooth: true, size: 'medium', language: 'en', sites: {}
});

export function normalizeSettings(value = {}) {
  const raw = value && typeof value === 'object' ? value : {};
  const sites = raw.sites && typeof raw.sites === 'object' && !Array.isArray(raw.sites) ? raw.sites : {};
  return {
    mode: ['both', 'top', 'bottom'].includes(raw.mode) ? raw.mode : 'both',
    position: ['left', 'right'].includes(raw.position) ? raw.position : 'right',
    smooth: typeof raw.smooth === 'boolean' ? raw.smooth : true,
    size: ['small', 'medium', 'large'].includes(raw.size) ? raw.size : 'medium',
    language: raw.language === 'ar' ? 'ar' : 'en',
    sites: Object.fromEntries(Object.entries(sites).filter(([key, val]) => parseHttpOrigin(key) === key && val === true))
  };
}

export function parseHttpOrigin(input) {
  try {
    const url = new URL(input);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (!url.hostname) return null;
    return url.origin;
  } catch { return null; }
}

/** Explicit exact hostname + scheme; no wildcard subdomain expansion. */
export function matchPattern(input) {
  const origin = parseHttpOrigin(input);
  if (!origin) throw new Error('This page does not allow extensions');
  const url = new URL(origin);
  return `${url.protocol}//${url.hostname}/*`;
}

export function scriptId(origin) {
  if (parseHttpOrigin(origin) !== origin) throw new Error('Invalid exact origin');
  let hash = 2166136261;
  for (const byte of new TextEncoder().encode(origin)) {
    hash ^= byte;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return `tb_${hash.toString(16).padStart(8, '0')}`;
}

export function canScroll(element) {
  return !!element && Number(element.scrollHeight) - Number(element.clientHeight) > 5;
}

/** Used only if the document viewport itself is not scrollable. */
export function findScrollTarget(doc, getStyle = globalThis.getComputedStyle) {
  if (canScroll(doc.scrollingElement)) return doc.scrollingElement;
  let candidate = null, score = 0;
  const nodes = Array.from(doc.querySelectorAll('body *')).slice(0, 500);
  for (const element of nodes) {
    if (!canScroll(element) || !element.getBoundingClientRect) continue;
    const style = getStyle(element);
    if (!/auto|scroll/.test(style.overflowY || '')) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width < 100 || rect.height < 100) continue;
    const value = (element.scrollHeight - element.clientHeight) * rect.width;
    if (value > score) { candidate = element; score = value; }
  }
  return candidate || doc.scrollingElement || null;
}
