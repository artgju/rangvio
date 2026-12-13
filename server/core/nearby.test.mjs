import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseNearby, defaultNearby, guestFor, renderNearby, validateNearby, windowKey } from './nearby-rules.mjs';
import { computeInsights } from './analytics-rules.mjs';
import { validateBrand, viewBrand } from './brand-rules.mjs';

const program = {
  ranks: [
    { id: 'member', name: 'Member', pointsRequired: 10 },
    { id: 'gold', name: 'Gold', pointsRequired: null },
  ],
  services: [{ id: 'cut', name: 'Haarschnitt', points: 3, active: true }, { id: 'wash', name: 'Wäsche', points: 1, active: true }],
};
const settings = validateNearby({
  enabled: true, locations: [{ latitude: 52.5, longitude: 13.4 }],
  windows: [{ label: 'Ruhige Stunde', days: [2], from: '14:00', to: '16:00', text: 'Jetzt ruhig, {vorname}.' }],
});
// Dienstag, 15. Dezember 2026, 15:00 Uhr in Berlin
const tuesday = new Date('2026-12-15T14:00:00Z');
const wednesday = new Date('2026-12-16T14:00:00Z');

test('Nähe-Momente wählen den passenden Text', () => {
  const guest = (extra) => ({ ...guestFor({ program, shopName: 'Studio Nord', name: 'Mika Weber', rankId: 'member', points: 8, visits: 4, lastVisitAt: '2026-12-10T10:00:00Z', now: wednesday }), ...extra });
  assert.equal(chooseNearby(settings, guest(), tuesday).key, 'window');
  assert.equal(chooseNearby(settings, guest(), tuesday).text, 'Jetzt ruhig, Mika.');
  assert.equal(chooseNearby(settings, guest(), wednesday).key, 'nearUp');
  assert.match(chooseNearby(settings, guest(), wednesday).text, /nur noch 2 Punkte bis Gold/);
  assert.equal(chooseNearby(settings, guest({ missing: 9, daysAway: 40 }), wednesday).key, 'comeback');
  assert.equal(chooseNearby(settings, guest({ missing: 9, visits: 0, daysAway: null }), wednesday).key, 'newbie');
  assert.equal(chooseNearby(settings, guest({ missing: 9, nextRank: null, top: true }), wednesday).key, 'top');
  assert.equal(chooseNearby({ ...settings, enabled: false }, guest(), wednesday), null);
  assert.equal(windowKey(settings, tuesday), settings.windows[0].id);
  assert.equal(windowKey(settings, wednesday), '');
  assert.equal(renderNearby('{unbekannt} {shop}', { shop: 'A' }), '{unbekannt} A');
});

test('Nähe-Momente prüfen Eingaben', () => {
  assert.throws(() => validateNearby({ enabled: true, locations: [] }), /mindestens einen Standort/);
  assert.throws(() => validateNearby({ radius: 20 }), /Umkreis/);
  assert.throws(() => validateNearby({ windows: [{ days: [1], from: '16:00', to: '14:00', text: 'abc' }] }), /Endzeit/);
  assert.throws(() => validateNearby({ scenarios: { default: { text: 'x'.repeat(200) } } }), /höchstens/);
  assert.equal(validateNearby({}).scenarios.default.on, true);
  assert.equal(defaultNearby().radius, 500);
});

test('Auswertung rechnet Besuche, Rückkehr und Chancen', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  const day = 86_400_000;
  const insights = computeInsights({
    now, days: 30, ranks: program.ranks, services: program.services,
    customers: [
      { id: 'a', name: 'Ana', rankId: 'member', points: 8, createdAt: now - 60 * day },
      { id: 'b', name: 'Ben', rankId: 'gold', points: 0, createdAt: now - 2 * day },
    ],
    bookings: [
      { customerId: 'a', staffName: 'team', services: [{ name: 'Haarschnitt', points: 3 }], points: 3, previousRank: 'Member', rank: 'Member', at: now - 50 * day },
      { customerId: 'a', staffName: 'team', services: [{ name: 'Haarschnitt', points: 3 }], points: 3, previousRank: 'Member', rank: 'Member', at: now - 40 * day },
      { customerId: 'b', staffName: 'team', services: [{ name: 'Wäsche', points: 1 }], points: 1, previousRank: 'Member', rank: 'Gold', at: now - day },
    ],
  });
  assert.equal(insights.kpis.visits, 1);
  assert.equal(insights.kpis.newMembers, 1);
  assert.equal(insights.kpis.rankUps, 1);
  assert.equal(insights.series.length, 30);
  assert.equal(insights.atRisk[0].name, 'Ana');
  assert.equal(insights.nearUp[0].name, 'Ana');
  assert.deepEqual(insights.funnel.map((step) => step.reached), [2, 1]);
  assert.ok(insights.ideas.length >= 2);
});

test('Kartendesign prüft Logos', () => {
  const pixel = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const brand = validateBrand({ logo: pixel, style: 'foil' });
  assert.equal(brand.logo.type, 'image/png');
  assert.throws(() => validateBrand({ logo: 'data:image/svg+xml;base64,PHN2Zy8+' }), /PNG oder WebP/);
  assert.throws(() => validateBrand({ style: 'neon' }), /Wirkung/);
  assert.equal(viewBrand({ id: 'x', tier: 'standard', brand }), null);
  assert.match(viewBrand({ id: 'x', tier: 'premium', brand }).logoUrl, /\.png$/);
  assert.equal(validateBrand({ logo: null }, brand).logo, null);
});
