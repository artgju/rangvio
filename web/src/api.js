import { PREVIEW, link } from './nav.js';
export async function api(path, options = {}) {
  if (PREVIEW) return (await import('./mock.js')).mockApi(path, options);
  let response;
  try {
    response = await fetch('/api' + path, {
      method: options.method ?? 'GET',
      credentials: 'same-origin',
      headers: options.body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
      cache: 'no-store',
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Die Verbindung ist unterbrochen. Versuch es bitte erneut.');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload === null) {
    const error = new Error(
      payload?.error ?? 'Die Anfrage konnte nicht verarbeitet werden. Versuch es bitte erneut.'
    );
    error.status = response.status;
    throw error;
  }
  return payload;
}

export const segment = encodeURIComponent;
export const shopPath = (id) => '/shops/' + segment(id);
export const publicShopPath = (slug) => '/public/shops/' + segment(slug);
export const cardHref = (token, options) => link('/c/' + segment(token), options);
export const demoCustomerHref = (slug) => link('/demo/kunde/' + segment(slug));
export const registrationHref = (slug) => link('/s/' + segment(slug));
export const registrationUrl = (slug) => PREVIEW ? location.href.split('#')[0] + registrationHref(slug) : window.location.origin + registrationHref(slug);
export const pointLabel = (points) =>
  new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(Number(points));
export const formatDate = (value) =>
  new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' }).format(new Date(value));

export function requestId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}
