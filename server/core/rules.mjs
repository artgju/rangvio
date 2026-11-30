import { randomUUID } from 'node:crypto';

export class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function invalid(message) {
  throw new ApiError(400, message);
}

export function record(value, message = 'Ungültige Eingabe.') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(message);
  return value;
}

export function label(value, message, max = 100) {
  if (typeof value !== 'string') invalid(message);
  const cleaned = value.trim().replace(/\s+/gu, ' ');
  if (cleaned.length < 2 || cleaned.length > max || /\p{Cc}/u.test(cleaned)) invalid(message);
  return cleaned;
}

export function boolean(value, message) {
  if (typeof value !== 'boolean') invalid(message);
  return value;
}

export function normalized(value) {
  return value.normalize('NFKC').toLocaleLowerCase('de-DE');
}

export function units(value, max, message) {
  const integer = Math.round(value * 100);
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > max ||
    Math.abs(value * 100 - integer) > 1e-6
  ) invalid(message);
  return integer;
}

function itemId(value) {
  if (value === undefined || value === '') return randomUUID();
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/u.test(value)) {
    invalid('Eine Regel hat eine ungültige Kennung.');
  }
  return value;
}

function unique(values, getKey, message) {
  if (new Set(values.map(getKey)).size !== values.length) invalid(message);
}

function expiryDays(value) {
  if (value === null || value === undefined || value === '') return null;
  if (!Number.isInteger(value) || value < 1 || value > 3650) {
    invalid('Die Gültigkeit muss zwischen 1 und 3650 Tagen liegen.');
  }
  return value;
}

export function validateProgram(input, previous) {
  if (
    !Array.isArray(input.services) || !input.services.length || input.services.length > 40 ||
    !Array.isArray(input.ranks) || !input.ranks.length || input.ranks.length > 12
  ) invalid('Erstelle 1 bis 40 Leistungen und 1 bis 12 Ränge.');

  const services = input.services.map((entry) => {
    const service = record(entry);
    return {
      id: itemId(service.id),
      name: label(service.name, 'Gib jeder Leistung einen Namen.', 80),
      points: units(service.points, 100_000, 'Punkte müssen zwischen 0 und 100.000 liegen und dürfen bis zu zwei Nachkommastellen haben.'),
      active: service.active === undefined ? true : boolean(service.active, 'Der Leistungsstatus ist ungültig.'),
    };
  });
  unique(services, (service) => service.id, 'Die Leistungskennungen müssen eindeutig sein.');
  unique(services, (service) => normalized(service.name), 'Eine Leistung ist doppelt vorhanden.');

  const serviceIds = new Set(services.map((service) => service.id));
  const ranks = input.ranks.map((entry, index) => {
    const rank = record(entry);
    const top = index === input.ranks.length - 1;
    const threshold = top ? null : units(rank.pointsRequired, 100_000, 'Für den Aufstieg sind positive Punkte mit bis zu zwei Nachkommastellen nötig.');
    if (threshold === 0) invalid('Für den Aufstieg sind positive Punkte nötig.');
    const discounts = Object.fromEntries(Object.entries(record(rank.discounts ?? {})).map(([id, percent]) => {
      if (!serviceIds.has(id)) invalid('Ein Rabatt verweist auf eine unbekannte Leistung.');
      return [id, units(percent, 100, 'Ein Rabatt muss zwischen 0 und 100 Prozent liegen und darf bis zu zwei Nachkommastellen haben.')];
    }));
    return {
      id: itemId(rank.id),
      name: label(rank.name, 'Gib jedem Rang einen Namen.', 60),
      pointsRequired: threshold,
      expiryDays: index === 0 ? null : expiryDays(rank.expiryDays),
      discounts,
    };
  });
  unique(ranks, (rank) => rank.id, 'Die Rangkennungen müssen eindeutig sein.');
  unique(ranks, (rank) => normalized(rank.name), 'Ein Rang ist doppelt vorhanden.');

  if (previous.services.some((service) => !serviceIds.has(service.id))) {
    invalid('Bestehende Leistungen kannst du deaktivieren. Ihre Buchungen bleiben dadurch nachvollziehbar.');
  }
  if (previous.ranks.some((rank, index) => ranks[index]?.id !== rank.id)) {
    invalid('Bestehende Ränge behalten ihre Reihenfolge. Weitere Ränge kannst du am Ende ergänzen.');
  }
  return { services, ranks };
}

export function viewRank(rank) {
  return {
    id: rank.id,
    name: rank.name,
    pointsRequired: rank.pointsRequired === null ? null : rank.pointsRequired / 100,
    expiryDays: rank.expiryDays,
    discounts: Object.fromEntries(Object.entries(rank.discounts).map(([id, value]) => [id, value / 100])),
  };
}

export function viewServices(services) {
  return services.map((service) => ({ ...service, points: service.points / 100 }));
}

export function viewShop(shop) {
  return {
    id: shop.id,
    slug: shop.slug,
    name: shop.name,
    tier: shop.tier,
    active: shop.active,
    selfManage: shop.self_manage,
    services: viewServices(shop.program.services),
    ranks: shop.program.ranks.map(viewRank),
  };
}

export function standardProgram(premium = false) {
  return {
    services: [
      { id: 'haircut', name: 'Haarschnitt', points: 300, active: true },
      { id: 'beard', name: 'Bartpflege', points: 200, active: true },
      { id: 'wash', name: 'Haarwäsche', points: 50, active: true },
    ],
    ranks: [
      { id: 'member', name: premium ? 'Tiger' : 'Member', pointsRequired: 1000, expiryDays: null, discounts: {} },
      { id: 'bronze', name: premium ? 'Löwe' : 'Bronze', pointsRequired: 1500, expiryDays: 180, discounts: { haircut: 500 } },
      { id: 'silver', name: premium ? 'Panther' : 'Silber', pointsRequired: 2000, expiryDays: 180, discounts: { haircut: 1000, beard: 500 } },
      { id: 'gold', name: premium ? 'Adler' : 'Gold', pointsRequired: null, expiryDays: 180, discounts: { haircut: 1500, beard: 1000 } },
    ],
  };
}

export function expiryFor(rank, enteredAt) {
  return rank.expiryDays === null ? null : new Date(new Date(enteredAt).getTime() + rank.expiryDays * 86_400_000);
}

export function rankAfterExpiry(customer, program, now) {
  let rankIndex = program.ranks.findIndex((rank) => rank.id === customer.rank_id);
  let enteredAt = new Date(customer.entered_rank_at);
  let expiry = expiryFor(program.ranks[rankIndex], enteredAt);
  const initialIndex = rankIndex;
  while (rankIndex > 0 && expiry && expiry <= now) {
    rankIndex -= 1;
    enteredAt = expiry;
    expiry = expiryFor(program.ranks[rankIndex], enteredAt);
  }
  return {
    rank: program.ranks[rankIndex],
    enteredAt,
    expiry,
    changed: rankIndex !== initialIndex,
  };
}
