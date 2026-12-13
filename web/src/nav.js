/**
 * Navigation. Im Server-Betrieb sind es echte Pfade. In der Vorschau (GitHub Pages, private Vorschau)
 * läuft alles in einer Seite: Ansichten stehen als einfacher Hash (#app, #karte), Schlüssel bleiben im Speicher.
 */
export const PREVIEW = import.meta.env.MODE === 'sales-preview';

const views = new Map([['start', '/']]);
let cardToken = null;
let demoFlag = false;

function slugFor(path) {
  if (path === '/' || path === '') return 'start';
  const [section, key, ...rest] = path.split('/').filter(Boolean);
  if (section === 'c') { cardToken = key; return 'karte'; }
  const slug = [section, key, ...rest].filter(Boolean).join('-').replace(/[^a-zA-Z0-9-]/g, '');
  views.set(slug, path);
  return slug;
}

/** Ziel für einen Link. */
export function link(path, { demo = false } = {}) {
  if (!PREVIEW) return path + (demo ? '?demo=1' : '');
  if (path.startsWith('/c/')) demoFlag = demo;
  return '#' + slugFor(path);
}

export function go(path, options = {}) {
  location.replace(link(path, options));
}

let lastPath = '/';

/** Aktueller Pfad. Sprungmarken innerhalb einer Seite (#demo, #main) lassen die Ansicht stehen. */
export function currentPath() {
  if (!PREVIEW) return location.pathname;
  const hash = decodeURIComponent(location.hash.slice(1));
  let path = null;
  if (!hash || hash === 'start') path = '/';
  else if (hash === 'karte') path = cardToken ? '/c/' + cardToken : '/app';
  else if (views.has(hash)) path = views.get(hash);
  else if (hash === 'app') path = '/app';
  else if (hash === 'karten') path = '/karten';
  else if (hash.startsWith('s-')) path = '/s/' + hash.slice(2);
  else if (hash.startsWith('demo-kunde-')) path = '/demo/kunde/' + hash.slice(11);
  if (path) lastPath = path;
  return lastPath;
}

export function isDemoView() {
  return PREVIEW ? demoFlag : new URLSearchParams(location.search).get('demo') === '1';
}
