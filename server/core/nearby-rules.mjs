/**
 * Nähe-Momente: Regeln für den Hinweis auf dem Sperrbildschirm, wenn ein Gast mit seiner Wallet-Karte
 * in die Nähe des Shops kommt. Reine Funktionen, die Server und Vorschau gemeinsam nutzen.
 */

export const nearbyLimits = { minRadius: 100, maxRadius: 1000, locations: 10, windows: 8, text: 110 };

export const scenarioOrder = ['nearUp', 'comeback', 'newbie', 'top', 'default'];

export const scenarioInfo = {
  window: { label: 'Zeitfenster', hint: 'Gilt nur an bestimmten Tagen und Uhrzeiten, zum Beispiel für eine ruhige Stunde.' },
  nearUp: { label: 'Kurz vor dem Aufstieg', hint: 'Dem Gast fehlt nur noch ein Besuch bis zum nächsten Rang.' },
  comeback: { label: 'Lange nicht da', hint: 'Der letzte Besuch liegt länger zurück als die eingestellte Zeit.' },
  newbie: { label: 'Neu dabei', hint: 'Der Gast hat die Karte, war aber noch nie zum Stempeln da.' },
  top: { label: 'Höchster Rang', hint: 'Für Gäste ganz oben auf der Leiter.' },
  default: { label: 'Alle anderen', hint: 'Greift immer, wenn keine andere Situation passt.' },
};

export const nearbyVariables = [
  ['vorname', 'Vorname'],
  ['shop', 'Shopname'],
  ['rang', 'Rang'],
  ['naechster_rang', 'Nächster Rang'],
  ['fehlende_punkte', 'Fehlende Punkte'],
  ['leistung', 'Beliebteste Leistung'],
  ['besuche', 'Besuche'],
  ['tage', 'Tage seit Besuch'],
];

export function defaultNearby() {
  return {
    enabled: false,
    radius: 500,
    comebackDays: 30,
    locations: [],
    scenarios: {
      nearUp: { on: true, text: '{vorname}, nur noch {fehlende_punkte} Punkte bis {naechster_rang}. Heute vorbeikommen?' },
      comeback: { on: true, text: 'Lange nicht gesehen, {vorname}! {shop} ist gleich um die Ecke.' },
      newbie: { on: true, text: 'Dein erster Stempel wartet, {vorname}. {shop} ist ganz in der Nähe.' },
      top: { on: true, text: 'Willkommen zurück, {vorname}. Dein {rang}-Vorteil gilt heute wie immer.' },
      default: { on: true, text: 'Du bist ganz in der Nähe von {shop}. Schau doch vorbei!' },
    },
    windows: [],
  };
}

const fail = (message) => { const error = new Error(message); error.invalid = true; throw error; };
const record = (value) => value && typeof value === 'object' && !Array.isArray(value) ? value : {};

function text(value, fallback) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string') fail('Ein Hinweistext ist ungültig.');
  const clean = value.replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/\s+/gu, ' ').trim();
  if (clean.length < 3) fail('Jeder aktive Hinweis braucht mindestens drei Zeichen.');
  if (clean.length > nearbyLimits.text) fail(`Ein Hinweis darf höchstens ${nearbyLimits.text} Zeichen lang sein.`);
  return clean;
}

const clock = /^([01]\d|2[0-3]):([0-5]\d)$/u;

/** Prüft und normalisiert die Einstellungen aus dem Editor. */
export function validateNearby(input, before = defaultNearby()) {
  const source = record(input);
  const base = { ...defaultNearby(), ...before };
  const enabled = source.enabled === undefined ? base.enabled : source.enabled === true;
  const radius = source.radius === undefined ? base.radius : Math.round(Number(source.radius));
  if (!Number.isFinite(radius) || radius < nearbyLimits.minRadius || radius > nearbyLimits.maxRadius) {
    fail(`Der Umkreis muss zwischen ${nearbyLimits.minRadius} und ${nearbyLimits.maxRadius} Metern liegen.`);
  }
  const comebackDays = source.comebackDays === undefined ? base.comebackDays : Math.round(Number(source.comebackDays));
  if (!Number.isFinite(comebackDays) || comebackDays < 7 || comebackDays > 365) fail('„Lange nicht da“ braucht 7 bis 365 Tage.');

  const rawLocations = source.locations === undefined ? base.locations : source.locations;
  if (!Array.isArray(rawLocations) || rawLocations.length > nearbyLimits.locations) fail(`Es sind höchstens ${nearbyLimits.locations} Standorte möglich.`);
  const locations = rawLocations.map((entry, index) => {
    const item = record(entry);
    const latitude = Number(item.latitude);
    const longitude = Number(item.longitude);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      fail(`Standort ${index + 1} hat ungültige Koordinaten.`);
    }
    const label = typeof item.label === 'string' && item.label.trim() ? item.label.trim().slice(0, 60) : `Standort ${index + 1}`;
    const id = typeof item.id === 'string' && /^[\w-]{1,40}$/u.test(item.id) ? item.id : `loc-${index + 1}`;
    return { id, label, latitude: Math.round(latitude * 1e6) / 1e6, longitude: Math.round(longitude * 1e6) / 1e6 };
  });
  if (enabled && !locations.length) fail('Lege mindestens einen Standort fest, bevor du Nähe-Momente einschaltest.');

  const rawScenarios = record(source.scenarios ?? base.scenarios);
  const scenarios = {};
  for (const key of scenarioOrder) {
    const entry = record(rawScenarios[key] ?? base.scenarios[key] ?? defaultNearby().scenarios[key]);
    const on = key === 'default' ? true : entry.on !== false;
    scenarios[key] = { on, text: text(entry.text, defaultNearby().scenarios[key].text) };
  }

  const rawWindows = source.windows === undefined ? base.windows : source.windows;
  if (!Array.isArray(rawWindows) || rawWindows.length > nearbyLimits.windows) fail(`Es sind höchstens ${nearbyLimits.windows} Zeitfenster möglich.`);
  const windows = rawWindows.map((entry, index) => {
    const item = record(entry);
    const days = Array.isArray(item.days) ? [...new Set(item.days.map(Number))].filter((day) => Number.isInteger(day) && day >= 1 && day <= 7).sort() : [];
    if (!days.length) fail(`Zeitfenster ${index + 1} braucht mindestens einen Wochentag.`);
    if (!clock.test(item.from ?? '') || !clock.test(item.to ?? '') || item.from >= item.to) fail(`Zeitfenster ${index + 1} braucht eine Start- und eine spätere Endzeit.`);
    const label = typeof item.label === 'string' && item.label.trim() ? item.label.trim().slice(0, 40) : `Zeitfenster ${index + 1}`;
    const id = typeof item.id === 'string' && /^[\w-]{1,40}$/u.test(item.id) ? item.id : `win-${index + 1}`;
    return { id, label, days, from: item.from, to: item.to, on: item.on !== false, text: text(item.text, '') };
  });
  return { enabled, radius, comebackDays, locations, scenarios, windows };
}

/** Wochentag (1 = Montag) und Uhrzeit in der Zeitzone des Shops. */
export function localMoment(now, timeZone = 'Europe/Berlin') {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map((part) => [part.type, part.value]));
  const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(parts.weekday) + 1;
  return { day, time: `${parts.hour}:${parts.minute}` };
}

export function activeWindow(nearby, now, timeZone) {
  const { day, time } = localMoment(now, timeZone);
  return (nearby?.windows ?? []).find((window) => window.on && window.days.includes(day) && time >= window.from && time < window.to) ?? null;
}

/** Kennung der aktuellen Zeitfenster-Lage. Ändert sie sich, müssen die Wallet-Karten neu ausgeliefert werden. */
export function windowKey(nearby, now, timeZone) {
  if (!nearby?.enabled) return '';
  return activeWindow(nearby, now, timeZone)?.id ?? '';
}

/**
 * Wählt den passenden Hinweis für einen Gast. Zeitfenster schlagen Situationen, danach gilt die Reihenfolge
 * Aufstieg, Rückkehr, Neu, Spitze, Standard.
 * guest: { name, rank, nextRank, missing, bestPoints, bestService, visits, daysAway, top }
 */
export function chooseNearby(nearby, guest, now = new Date(), timeZone) {
  if (!nearby?.enabled || !nearby.locations?.length) return null;
  const window = activeWindow(nearby, now, timeZone);
  let key;
  let template;
  if (window) {
    key = 'window';
    template = window.text;
  } else {
    const matches = {
      nearUp: Boolean(guest.nextRank) && guest.missing > 0 && guest.bestPoints > 0 && guest.missing <= guest.bestPoints,
      comeback: guest.daysAway !== null && guest.daysAway >= nearby.comebackDays,
      newbie: guest.visits === 0,
      top: Boolean(guest.top),
      default: true,
    };
    key = scenarioOrder.find((name) => matches[name] && nearby.scenarios[name]?.on);
    template = nearby.scenarios[key].text;
  }
  return { key, label: key === 'window' ? window.label : scenarioInfo[key].label, text: renderNearby(template, guest) };
}

const number = (value) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(value);

export function renderNearby(template, guest) {
  const values = {
    vorname: (guest.name ?? '').trim().split(/\s+/u)[0] || 'du',
    shop: guest.shop ?? '',
    rang: guest.rank ?? '',
    naechster_rang: guest.nextRank ?? guest.rank ?? '',
    fehlende_punkte: number(Math.max(0, guest.missing ?? 0)),
    leistung: guest.bestService ?? '',
    besuche: number(guest.visits ?? 0),
    tage: number(guest.daysAway ?? 0),
  };
  return template.replace(/\{([a-z_]+)\}/gu, (match, name) => Object.hasOwn(values, name) ? values[name] : match)
    .replace(/\s+/gu, ' ').trim();
}

/** Baut die Gastdaten für chooseNearby. unit: Faktor, in dem Punkte gespeichert sind (Server 100, Vorschau 1). */
export function guestFor({ program, shopName, name, rankId, points, visits, lastVisitAt, now = new Date(), unit = 1 }) {
  const index = Math.max(0, program.ranks.findIndex((rank) => rank.id === rankId));
  const rank = program.ranks[index];
  const next = program.ranks[index + 1];
  const best = program.services.filter((service) => service.active).sort((a, b) => b.points - a.points)[0];
  return {
    name, shop: shopName, rank: rank.name, nextRank: next?.name ?? null,
    missing: next && rank.pointsRequired !== null ? (rank.pointsRequired - points) / unit : 0,
    bestPoints: (best?.points ?? 0) / unit, bestService: best?.name ?? '',
    visits, daysAway: lastVisitAt ? Math.floor((now - new Date(lastVisitAt)) / 86_400_000) : null,
    top: !next,
  };
}
