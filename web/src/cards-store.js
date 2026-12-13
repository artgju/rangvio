/** Alle Karten, die auf diesem Gerät geöffnet wurden. Ein Gast kann so Karten mehrerer Läden sammeln. */
const KEY = 'rangvio:cards';

export function savedCards() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list.filter((entry) => typeof entry?.token === 'string') : [];
  } catch {
    return [];
  }
}

function store(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 20)));
    window.dispatchEvent(new Event('rangvio:cards'));
  } catch {
    /* privater Modus: Kartenmappe bleibt leer */
  }
}

export function summaryOf(token, card) {
  return {
    token,
    shopName: card.shopName,
    shopSlug: card.shopSlug,
    name: card.name,
    rank: card.rank?.name,
    rankIndex: card.rankIndex ?? 0,
    ranks: card.ladder?.length ?? 1,
    points: card.points,
    goal: card.nextRank ? Number(card.rank?.pointsRequired) : null,
    nextRank: card.nextRank?.name ?? null,
    brand: card.brand ?? null,
    visits: card.activity?.visits ?? 0,
    lastVisitAt: card.activity?.lastVisitAt ?? null,
    seenAt: Date.now(),
  };
}

/** Merkt sich eine Karte. Eine neue Karte desselben Ladens ersetzt die alte (zum Beispiel nach Ersatz). */
export function rememberCard(token, card) {
  const entry = summaryOf(token, card);
  const rest = savedCards().filter((item) => item.token !== token && item.shopSlug !== entry.shopSlug);
  store([entry, ...rest]);
}

export function updateCards(entries) {
  const byToken = new Map(entries.map((entry) => [entry.token, entry]));
  store(savedCards().flatMap((item) => {
    const fresh = byToken.get(item.token);
    if (!fresh) return [item];
    if (fresh.missing) return [];
    if (fresh.paused) return [{ ...item, paused: true }];
    return [{ ...summaryOf(item.token, fresh), seenAt: item.seenAt, paused: false }];
  }));
}

export function forgetCard(token) {
  store(savedCards().filter((item) => item.token !== token));
}
