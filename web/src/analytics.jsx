import React, { useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, BellRing, Flame, Lightbulb, Sparkles, TrendingDown, TrendingUp, UserRoundX } from 'lucide-react';
import { api, shopPath } from './api.js';
import { Button, Notice } from './ui.jsx';
import { Insignia } from './card.jsx';
import './studio.css';

const number = (value, digits = 0) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: digits }).format(value);
const percent = (value) => `${number(value * 100)} %`;
const shortDay = (day) => new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(day + 'T12:00:00Z'));
const weekday = (day) => new Intl.DateTimeFormat('de-DE', { weekday: 'short', timeZone: 'UTC' }).format(new Date(day + 'T12:00:00Z'));
const initials = (name) => name.trim().split(/\s+/u).slice(0, 2).map((word) => word[0]).join('').toLocaleUpperCase('de-DE');
const ago = (value) => {
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60_000);
  if (minutes < 1) return 'gerade eben';
  if (minutes < 60) return `vor ${minutes} Min.`;
  if (minutes < 1440) return `vor ${Math.round(minutes / 60)} Std.`;
  return new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' }).format(new Date(value));
};
const ideaIcons = { peak: Flame, up: Sparkles, risk: UserRoundX, return: Lightbulb, grow: TrendingUp, dip: TrendingDown };

function Delta({ now, before, rate = false }) {
  if (before === undefined || before === null) return null;
  if (!before && !now) return <small className="an-delta">wie zuvor</small>;
  const diff = rate ? Math.round((now - before) * 100) : before ? Math.round((now - before) / before * 100) : 100;
  if (diff === 0) return <small className="an-delta">wie zuvor</small>;
  const up = diff > 0;
  return (
    <small className="an-delta" data-dir={up ? 'up' : 'down'}>
      {up ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{up ? '+' : ''}{diff}{rate ? ' Pkt.' : ' %'}
    </small>
  );
}

function Kpi({ label, value, hint, delta, hot = false }) {
  return (
    <div className={'kpi' + (hot ? ' hot' : '')}>
      <span>{label}</span>
      <strong>{value}</strong>
      <div className="an-kpi-foot">{delta}<small>{hint}</small></div>
    </div>
  );
}

/** Besuche pro Tag. Neue Mitglieder sind ein eigener, schmaler Streifen darunter (keine zweite Achse). */
function VisitChart({ series }) {
  const [hover, setHover] = useState(null);
  const peak = Math.max(1, ...series.map((day) => day.visits));
  const joins = Math.max(1, ...series.map((day) => day.newMembers));
  const every = series.length > 31 ? 14 : series.length > 8 ? 7 : 1;
  const active = hover === null ? null : series[hover];
  return (
    <div className="an-chart" onMouseLeave={() => setHover(null)}>
      <div className="an-tip" data-show={active ? '' : undefined} style={{ '--x': hover === null ? 0 : (hover + 0.5) / series.length }}>
        {active && <><strong>{shortDay(active.day)}</strong><span>{active.visits} {active.visits === 1 ? 'Besuch' : 'Besuche'}</span><span>{active.newMembers} neu</span></>}
      </div>
      <div className="an-bars" role="img" aria-label={`Besuche pro Tag, höchstens ${peak}`} style={{ '--n': series.length }}>
        {series.map((day, index) => (
          <button type="button" key={day.day} className="an-bar" data-active={hover === index ? '' : undefined}
            onMouseEnter={() => setHover(index)} onFocus={() => setHover(index)} onBlur={() => setHover(null)}
            aria-label={`${shortDay(day.day)}: ${day.visits} Besuche, ${day.newMembers} neue Mitglieder`}>
            <i data-zero={day.visits ? undefined : ''} style={{ height: `${day.visits / peak * 100}%`, animationDelay: `${Math.min(index, 40) * 12}ms` }} />
          </button>
        ))}
      </div>
      <div className="an-joins" aria-hidden="true" style={{ '--n': series.length }}>
        {series.map((day, index) => <i key={day.day} data-active={hover === index ? '' : undefined} style={{ opacity: day.newMembers ? 0.25 + day.newMembers / joins * 0.75 : 0.06 }} />)}
      </div>
      <div className="an-axis" style={{ '--n': series.length }}>
        {series.map((day, index) => <small key={day.day}>{(series.length - 1 - index) % every === 0 ? (series.length <= 8 ? weekday(day.day) : shortDay(day.day)) : ''}</small>)}
      </div>
      <div className="an-legend"><span><i className="an-key-bar" />Besuche</span><span><i className="an-key-join" />Neue Mitglieder</span></div>
    </div>
  );
}

function Heatmap({ heatmap, peak }) {
  const total = heatmap.flat().reduce((sum, count) => sum + count, 0);
  const used = heatmap.flatMap((hours) => hours.map((count, hour) => count ? hour : null)).filter((hour) => hour !== null);
  const from = Math.min(8, ...used);
  const to = Math.max(20, ...used);
  const hours = Array.from({ length: to - from + 1 }, (_, index) => from + index);
  const max = Math.max(1, ...heatmap.flat());
  const days = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  return (
    <div className="an-heat" style={{ '--cols': hours.length }}>
      <span />
      {hours.map((hour) => <small key={hour} className="an-heat-hour">{hour % 2 === 0 ? hour : ''}</small>)}
      {heatmap.map((row, day) => (
        <React.Fragment key={day}>
          <small className="an-heat-day">{days[day]}</small>
          {hours.map((hour) => {
            const count = row[hour];
            return <i key={hour} title={`${days[day]} ${hour}–${hour + 1} Uhr: ${count} ${count === 1 ? 'Besuch' : 'Besuche'}`} style={{ '--v': count / max }} data-zero={count ? undefined : ''} />;
          })}
        </React.Fragment>
      ))}
      {!total && <p className="an-empty">Noch keine Besuche in diesem Zeitraum.</p>}
      {peak && <p className="an-heat-note">Stärkste Stunde: <strong>{peak.day}, {peak.hour} Uhr</strong></p>}
    </div>
  );
}

function Funnel({ funnel, ranks }) {
  const top = Math.max(1, funnel[0]?.reached ?? 1);
  return (
    <div className="an-funnel">
      {funnel.map((step, index) => (
        <div className="an-step" key={step.name}>
          <Insignia tier={index} size={16} />
          <div className="an-step-bar"><i style={{ width: `${Math.max(step.reached ? 2 : 0, step.reached / top * 100)}%` }} /><span>{step.name}</span></div>
          <strong>{number(step.reached)}</strong>
          <small>{index === 0 ? `${number(ranks[0]?.members ?? 0)} hier` : funnel[index - 1].reached ? `${Math.round(step.reached / funnel[index - 1].reached * 100)} % weiter` : '–'}</small>
        </div>
      ))}
    </div>
  );
}

export function Analytics({ shop, onNavigate }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    api(shopPath(shop.id) + '/insights?days=' + days, { signal: controller.signal })
      .then(({ insights }) => setData(insights))
      .catch((err) => { if (err.name !== 'AbortError') setError(err.message); });
    return () => controller.abort();
  }, [shop.id, days]);

  if (error) return <Notice>{error}</Notice>;
  if (!data) return <div className="kpis">{[0, 1, 2, 3].map((key) => <div key={key} className="kpi"><span>&nbsp;</span><strong className="qr-placeholder" style={{ height: 40, aspectRatio: 'auto', width: '60%' }} /></div>)}</div>;
  const { kpis, previous } = data;
  const services = Math.max(1, ...data.topServices.map((service) => service.count));
  const team = Math.max(1, ...data.team.map((member) => member.visits));

  return (
    <div className="insights an">
      <div className="an-head">
        <div><h2>Auswertung</h2><p className="fine">{number(kpis.members)} Mitglieder · {number(kpis.walletCards)} Karten in Apple oder Google Wallet</p></div>
        <div className="segmented" role="radiogroup" aria-label="Zeitraum">
          {[7, 30, 90].map((value) => <button key={value} type="button" role="radio" aria-checked={days === value} onClick={() => setDays(value)}>{value} Tage</button>)}
        </div>
      </div>

      {data.ideas.length > 0 && (
        <ul className="an-ideas" aria-label="Erkenntnisse">
          {data.ideas.map((idea) => {
            const Icon = ideaIcons[idea.tone] ?? Lightbulb;
            return <li key={idea.text} data-tone={idea.tone}><Icon size={17} aria-hidden="true" /><span>{idea.text}</span></li>;
          })}
        </ul>
      )}

      <div className="kpis an-kpis">
        <Kpi label="Besuche" value={number(kpis.visits)} hint={`${days} Tage`} delta={<Delta now={kpis.visits} before={previous.visits} />} />
        <Kpi label="Gäste" value={number(kpis.guests)} hint={`Ø ${number(kpis.avgVisits, 1)} Besuche`} delta={<Delta now={kpis.guests} before={previous.guests} />} />
        <Kpi label="Rückkehr" value={percent(kpis.returnRate)} hint="kamen mehrmals" delta={<Delta now={kpis.returnRate} before={previous.returnRate} rate />} />
        <Kpi label="Neue Mitglieder" value={number(kpis.newMembers)} hint={`${days} Tage`} delta={<Delta now={kpis.newMembers} before={previous.newMembers} />} />
        <Kpi label="Aufstiege" value={number(kpis.rankUps)} hint={`${days} Tage`} delta={<Delta now={kpis.rankUps} before={previous.rankUps} />} hot />
        <Kpi label="Rhythmus" value={kpis.avgGapDays === null ? '–' : `${number(kpis.avgGapDays)} T.`} hint="Ø zwischen zwei Besuchen" />
      </div>

      <section className="panel">
        <div className="panel-heading"><div><h2>Besuche und Neuzugänge</h2><p>{data.bestDay ? `Bester Wochentag: ${data.bestDay}` : 'Pro Tag im gewählten Zeitraum'}</p></div></div>
        <VisitChart series={data.series} />
      </section>

      <div className="insight-grid">
        <section className="panel">
          <div className="panel-heading"><div><h2>Wann deine Gäste kommen</h2><p>Wochentag und Uhrzeit</p></div></div>
          <Heatmap heatmap={data.heatmap} peak={data.peak} />
        </section>
        <section className="panel">
          <div className="panel-heading"><div><h2>Beliebteste Leistungen</h2><p>Wie oft gebucht</p></div></div>
          {data.topServices.length ? <div className="an-hbars">{data.topServices.map((service) => (
            <div key={service.name} className="an-hbar"><span>{service.name}</span><div><i style={{ width: `${service.count / services * 100}%` }} /></div><strong>{number(service.count)}</strong></div>
          ))}</div> : <p className="fine">Noch keine Buchungen in diesem Zeitraum.</p>}
        </section>
      </div>

      <div className="insight-grid an-even">
        <section className="panel">
          <div className="panel-heading"><div><h2>Rangleiter</h2><p>Wie viele erreichen welchen Rang?</p></div></div>
          <Funnel funnel={data.funnel} ranks={data.ranks} />
        </section>
        <section className="panel">
          <div className="panel-heading"><div><h2>Team</h2><p>Stempel pro Zugang</p></div></div>
          {data.team.length ? <div className="an-hbars">{data.team.map((member) => (
            <div key={member.name} className="an-hbar"><span>{member.name}</span><div><i style={{ width: `${member.visits / team * 100}%` }} /></div><strong>{number(member.visits)}</strong></div>
          ))}</div> : <p className="fine">Noch keine Stempel in diesem Zeitraum.</p>}
        </section>
      </div>

      <div className="insight-grid an-even">
        <section className="panel an-chance">
          <div className="panel-heading"><span className="section-icon"><Sparkles size={19} /></span><div><h2>Kurz vor dem Aufstieg</h2><p>{data.nearUpCount ? `${data.nearUpCount} Gäste brauchen nur noch einen Besuch` : 'Gerade niemand knapp davor'}</p></div></div>
          {data.nearUp.length > 0 && <ul className="feed">{data.nearUp.map((guest) => (
            <li key={guest.name}><span className="avatar" aria-hidden="true">{initials(guest.name)}</span><span><strong>{guest.name}</strong><small>{guest.rank} → {guest.nextRank}</small></span><span className="points">−{number(guest.missing, 2)}</span></li>
          ))}</ul>}
        </section>
        <section className="panel an-chance">
          <div className="panel-heading"><span className="section-icon"><UserRoundX size={19} /></span><div><h2>Lange nicht da</h2><p>{data.atRiskCount ? `${data.atRiskCount} Stammgäste fehlen länger als sonst` : 'Alle Stammgäste kommen im Rhythmus'}</p></div></div>
          {data.atRisk.length > 0 && <ul className="feed">{data.atRisk.map((guest) => (
            <li key={guest.name}><span className="avatar" aria-hidden="true">{initials(guest.name)}</span><span><strong>{guest.name}</strong><small>{guest.rank} · {guest.visits} Besuche</small></span><span className="points an-away">{guest.daysAway} T.</span></li>
          ))}</ul>}
        </section>
      </div>
      {(data.nearUpCount > 0 || data.atRiskCount > 0) && onNavigate && (
        <div className="an-cta">
          <BellRing size={18} aria-hidden="true" />
          <span>Diese Gäste holst du mit einem persönlichen Hinweis auf dem Sperrbildschirm zurück, sobald sie in der Nähe sind.</span>
          <Button variant="outline" onClick={() => onNavigate('nearby')}>Nähe-Momente einrichten</Button>
        </div>
      )}

      <section className="panel">
        <div className="panel-heading"><div><h2>Zuletzt gestempelt</h2><p>Live aus deinem Laden</p></div></div>
        {data.recent.length ? <ul className="feed">{data.recent.map((entry) => (
          <li key={entry.bookedAt + entry.name}>
            <span className="avatar" aria-hidden="true">{initials(entry.name)}</span>
            <span><strong>{entry.name}{entry.rankUp && <span className="up">↑ {entry.rankUp}</span>}</strong><small>{entry.services.join(' + ')} · {ago(entry.bookedAt)}</small></span>
            <span className="points">+{number(entry.points, 2)}</span>
          </li>
        ))}</ul> : <p className="fine">Noch keine Besuche. Der erste Stempel ist der schönste.</p>}
      </section>
    </div>
  );
}
