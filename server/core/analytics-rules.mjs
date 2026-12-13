/**
 * Auswertung für Inhaber. Reine Funktion, die Server und Vorschau gemeinsam nutzen.
 * Alle Punkte kommen in Anzeige-Einheiten an. Zeiten als Date, ISO-Text oder Millisekunden.
 */
import { localMoment } from './nearby-rules.mjs';

const DAY = 86_400_000;
const weekdays = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const time = (value) => value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value);
const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;

function localDay(ms, timeZone) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
}

function hourOf(ms, timeZone) {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(ms));
}

function summary(bookings, customers, from, to) {
  const inRange = bookings.filter((entry) => entry.at >= from && entry.at < to);
  const perGuest = new Map();
  for (const entry of inRange) perGuest.set(entry.customerId, (perGuest.get(entry.customerId) ?? 0) + 1);
  const guests = perGuest.size;
  const returning = [...perGuest.values()].filter((count) => count >= 2).length;
  return {
    visits: inRange.length,
    guests,
    newMembers: customers.filter((customer) => customer.createdAt >= from && customer.createdAt < to).length,
    rankUps: inRange.filter((entry) => entry.previousRank !== entry.rank).length,
    points: round(inRange.reduce((sum, entry) => sum + entry.points, 0), 2),
    returnRate: guests ? round(returning / guests, 3) : 0,
  };
}

export const periods = [7, 30, 90];

export function computeInsights({
  now = Date.now(), days = 30, timeZone = 'Europe/Berlin', ranks, services, customers: rawCustomers, bookings: rawBookings, walletCards = 0,
}) {
  const end = time(now);
  const period = periods.includes(days) ? days : 30;
  const start = end - period * DAY;
  const customers = rawCustomers.map((customer) => ({ ...customer, createdAt: time(customer.createdAt) }));
  const bookings = rawBookings.map((entry) => ({ ...entry, at: time(entry.at) })).sort((a, b) => a.at - b.at);
  const current = summary(bookings, customers, start, end);
  const previous = summary(bookings, customers, start - period * DAY, start);

  const history = new Map();
  for (const entry of bookings) {
    const list = history.get(entry.customerId) ?? [];
    list.push(entry.at);
    history.set(entry.customerId, list);
  }
  const gaps = [];
  for (const list of history.values()) for (let index = 1; index < list.length; index += 1) gaps.push((list[index] - list[index - 1]) / DAY);
  const avgGapDays = gaps.length ? round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length) : null;

  const series = Array.from({ length: period }, (_, offset) => {
    const at = end - (period - 1 - offset) * DAY;
    return { day: localDay(at, timeZone), visits: 0, newMembers: 0 };
  });
  const slot = new Map(series.map((entry, index) => [entry.day, index]));
  const heatmap = Array.from({ length: 7 }, () => Array(24).fill(0));
  const serviceCount = new Map();
  const team = new Map();
  for (const entry of bookings) {
    if (entry.at < start || entry.at >= end) continue;
    const index = slot.get(localDay(entry.at, timeZone));
    if (index !== undefined) series[index].visits += 1;
    heatmap[localMoment(new Date(entry.at), timeZone).day - 1][hourOf(entry.at, timeZone)] += 1;
    for (const service of entry.services) {
      const item = serviceCount.get(service.name) ?? { name: service.name, count: 0, points: 0 };
      item.count += 1;
      item.points = round(item.points + (service.points ?? 0), 2);
      serviceCount.set(service.name, item);
    }
    if (entry.staffName) team.set(entry.staffName, (team.get(entry.staffName) ?? 0) + 1);
  }
  for (const customer of customers) {
    const index = customer.createdAt >= start && customer.createdAt < end ? slot.get(localDay(customer.createdAt, timeZone)) : undefined;
    if (index !== undefined) series[index].newMembers += 1;
  }

  let peak = null;
  heatmap.forEach((hours, day) => hours.forEach((count, hour) => { if (count && (!peak || count > peak.count)) peak = { day, hour, count }; }));
  const byWeekday = heatmap.map((hours) => hours.reduce((sum, count) => sum + count, 0));
  const bestDay = Math.max(...byWeekday) > 0 ? byWeekday.indexOf(Math.max(...byWeekday)) : null;

  const counts = Object.fromEntries(ranks.map((rank) => [rank.id, 0]));
  for (const customer of customers) if (Object.hasOwn(counts, customer.rankId)) counts[customer.rankId] += 1;
  const rankRows = ranks.map((rank) => ({ id: rank.id, name: rank.name, members: counts[rank.id] }));
  const funnel = rankRows.map((rank, index) => ({ name: rank.name, reached: rankRows.slice(index).reduce((sum, item) => sum + item.members, 0) }));

  const best = services.filter((service) => service.active).sort((a, b) => b.points - a.points)[0];
  const rankIndex = new Map(ranks.map((rank, index) => [rank.id, index]));
  const atRisk = [];
  const nearUp = [];
  for (const customer of customers) {
    const list = history.get(customer.id) ?? [];
    const index = rankIndex.get(customer.rankId) ?? 0;
    const rank = ranks[index];
    const next = ranks[index + 1];
    if (list.length) {
      const last = list.at(-1);
      const away = (end - last) / DAY;
      const own = list.length > 1 ? (last - list[0]) / DAY / (list.length - 1) : null;
      const threshold = Math.max(21, own ? own * 2 : 0);
      if (away >= threshold && away <= 180) {
        atRisk.push({ name: customer.name, rank: rank?.name ?? '', visits: list.length, lastVisitAt: new Date(last).toISOString(), daysAway: Math.floor(away) });
      }
    }
    if (next && rank.pointsRequired !== null && best) {
      const missing = round(rank.pointsRequired - customer.points, 2);
      if (missing > 0 && missing <= best.points) nearUp.push({ name: customer.name, rank: rank.name, nextRank: next.name, missing });
    }
  }
  atRisk.sort((a, b) => b.visits - a.visits || a.daysAway - b.daysAway);
  nearUp.sort((a, b) => a.missing - b.missing);

  const names = new Map(customers.map((customer) => [customer.id, customer.name]));
  const recent = bookings.slice(-8).reverse().map((entry) => ({
    name: names.get(entry.customerId) ?? 'Gast',
    services: entry.services.map((service) => service.name),
    points: entry.points,
    rankUp: entry.previousRank !== entry.rank ? entry.rank : null,
    bookedAt: new Date(entry.at).toISOString(),
  }));

  const ideas = [];
  if (peak) ideas.push({ tone: 'peak', text: `${weekdays[peak.day]} gegen ${peak.hour} Uhr ist deine stärkste Stunde.` });
  if (nearUp.length) ideas.push({ tone: 'up', text: `${nearUp.length} ${nearUp.length === 1 ? 'Gast steht' : 'Gäste stehen'} einen Besuch vor dem Aufstieg. Ein Nähe-Moment bringt sie heute rein.` });
  if (atRisk.length) ideas.push({ tone: 'risk', text: `${atRisk.length} ${atRisk.length === 1 ? 'Stammgast war' : 'Stammgäste waren'} länger nicht da als sonst. Hol sie mit „Lange nicht da“ zurück.` });
  if (current.returnRate > 0) ideas.push({ tone: 'return', text: `${Math.round(current.returnRate * 100)} % deiner Gäste kamen in diesem Zeitraum mehr als einmal.` });
  if (previous.visits && current.visits !== previous.visits) {
    const change = Math.round((current.visits - previous.visits) / previous.visits * 100);
    ideas.push({ tone: change > 0 ? 'grow' : 'dip', text: `${change > 0 ? '+' : ''}${change} % Besuche gegenüber den ${period} Tagen davor.` });
  }

  return {
    period,
    kpis: {
      members: customers.length, ...current,
      avgVisits: current.guests ? round(current.visits / current.guests) : 0,
      avgGapDays, walletCards,
    },
    previous,
    series,
    heatmap,
    peak: peak ? { day: weekdays[peak.day], hour: peak.hour, visits: peak.count } : null,
    bestDay: bestDay === null ? null : weekdays[bestDay],
    topServices: [...serviceCount.values()].sort((a, b) => b.count - a.count).slice(0, 6),
    ranks: rankRows,
    funnel,
    atRisk: atRisk.slice(0, 6),
    atRiskCount: atRisk.length,
    nearUp: nearUp.slice(0, 6),
    nearUpCount: nearUp.length,
    team: [...team.entries()].map(([name, visits]) => ({ name, visits })).sort((a, b) => b.visits - a.visits),
    recent,
    ideas,
  };
}
