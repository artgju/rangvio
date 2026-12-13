import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, LockKeyhole, Maximize2, RefreshCw, Sparkles, X } from 'lucide-react';
import { api, cardHref, formatDate, pointLabel, publicShopPath, segment } from './api.js';
import { Brand, Button, CopyField, Field, Footer, Loading, Notice, QrImage } from './ui.jsx';
import { Insignia, LoyaltyCard, Stamp, materialFor, materialNames } from './card.jsx';
import { isDemoView, link } from './nav.js';
import { rememberCard } from './cards-store.js';
import { CardsSwitch } from './cards.jsx';
import './customer.css';

function CustomerPage({ demo = false, shop, children }) {
  return (
    <div className="rv-customer grain">
      <header className="rc-masthead">
        <div className="rc-container">
          <Brand />
          {demo ? <a className="rc-demo-back" href={link('/app')}><ArrowLeft size={15} />Testzugänge</a>
            : shop && <span className="rc-masthead-shop">{shop}</span>}
        </div>
      </header>
      {children}
      <Footer />
    </div>
  );
}

function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 5) return 'Gute Nacht';
  if (hour < 11) return 'Guten Morgen';
  if (hour < 18) return 'Hallo';
  return 'Guten Abend';
}

const firstName = (name = '') => name.trim().split(/\s+/u)[0] ?? '';

function relativeDays(value) {
  const days = Math.round((Date.now() - new Date(value).getTime()) / 86_400_000);
  if (days <= 0) return 'heute';
  if (days === 1) return 'gestern';
  if (days < 7) return `vor ${days} Tagen`;
  if (days < 14) return 'vor einer Woche';
  if (days < 60) return `vor ${Math.round(days / 7)} Wochen`;
  return 'am ' + formatDate(value);
}

export function Registration({ slug }) {
  const [shop, setShop] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api(publicShopPath(slug), { signal: controller.signal })
      .then(({ shop }) => setShop(shop))
      .catch((err) => { if (err.name !== 'AbortError') setError(err.message); });
    return () => controller.abort();
  }, [slug]);

  async function register(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const { card } = await api(publicShopPath(slug) + '/register', { method: 'POST', body: fields });
      location.replace(cardHref(card.token));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <CustomerPage shop={shop?.name}>
      <main id="main" className="rc-main rc-container rc-enroll">
        <div className="rc-enroll-card">
          <LoyaltyCard brand={shop?.brand} shop={shop?.name ?? ' '} rank="Mitglied" label="Dein Status ab heute" holder={name.trim()} meta="Nr. 0001" material="graphite" />
          <p className="rc-enroll-hint"><Sparkles size={14} aria-hidden="true" />Deine Karte entsteht, während du tippst.</p>
        </div>
        <section className="rc-form-section">
          <span className="kicker">{shop ? shop.name : 'Treuekarte'}</span>
          <h1>Werde <em className="serif">Stammgast</em>.</h1>
          <p className="rc-lede">Jeder Besuch zählt. Sammle Punkte, steig im Rang auf und schalte Vorteile frei, die nur Stammgäste bekommen.</p>
          {!shop && !error && <Loading />}
          <Notice>{error}</Notice>
          {shop?.active && (
            <form className="rc-register-form" onSubmit={register}>
              <Field label="Vor- und Nachname"><input name="name" autoComplete="name" minLength={2} maxLength={100} required value={name} onChange={(event) => setName(event.target.value)} /></Field>
              <Field label="Straße und Hausnummer"><input name="street" autoComplete="address-line1" minLength={2} maxLength={120} required /></Field>
              <Button type="submit" className="full large" busy={busy}>Karte prägen <ArrowRight size={18} /></Button>
              <p className="rc-data-note"><LockKeyhole size={15} /><span>Keine App, kein Passwort. Name und Straße brauchen wir nur, damit dein Shop dir eine verlorene Karte ersetzen kann.</span></p>
            </form>
          )}
          {shop && !shop.active && <Notice tone="info">Die Anmeldung für diesen Shop ist gerade geschlossen.</Notice>}
        </section>
      </main>
    </CustomerPage>
  );
}

function WalletLink({ provider, enabled, token }) {
  const apple = provider === 'apple';
  const name = apple ? 'Apple Wallet' : 'Google Wallet';
  if (!enabled) return null;
  return (
    <a className="rc-provider" href={`/api/wallet/${provider}/${segment(token)}`}>
      <img src={`/assets/${provider}-wallet-de-v1.svg`} alt={`Zu ${name} hinzufügen`} />
    </a>
  );
}

/** Merkt sich, was der Kunde zuletzt gesehen hat, damit neue Stempel und Aufstiege gefeiert werden. */
function useMoments(card, token) {
  const [moment, setMoment] = useState(null);
  const key = 'rangvio:seen:' + token;
  useEffect(() => {
    if (!card) return;
    let seen = null;
    try { seen = JSON.parse(localStorage.getItem(key)); } catch { /* privat */ }
    const now = { revision: card.revision, rankIndex: card.rankIndex, visits: card.activity?.visits ?? 0 };
    try { localStorage.setItem(key, JSON.stringify(now)); } catch { /* privat */ }
    if (!seen || seen.revision === now.revision) return;
    const latest = card.activity?.recent?.[0];
    if (now.rankIndex > seen.rankIndex) setMoment({ kind: 'rankup', rank: card.rank.name, points: latest?.points });
    else if (now.visits > seen.visits && latest) setMoment({ kind: 'stamp', points: latest.points, id: now.revision });
  }, [card?.revision, key]);
  return [moment, () => setMoment(null)];
}

function Ascension({ card, material, onClose }) {
  const close = useRef(null);
  useEffect(() => { close.current?.focus(); }, []);
  return (
    <div className="rc-ascension" role="dialog" aria-modal="true" aria-labelledby="ascension-title" data-material={material}>
      <div className="rc-ascension-rays" aria-hidden="true" />
      <div className="rc-ascension-inner">
        <span className="kicker">Aufgestiegen</span>
        <h2 id="ascension-title">Willkommen in <em className="serif">{card.rank.name}</em>.</h2>
        <div className="rc-ascension-card">
          <LoyaltyCard brand={card.brand} shop={card.shopName} rank={card.rank.name} material={material} tier={card.rankIndex} holder={card.name} meta={materialNames[material]} />
        </div>
        <p>Deine Karte trägt jetzt {materialNames[material]}. Deine neuen Vorteile gelten ab dem nächsten Besuch.</p>
        <Button ref={close} className="large" onClick={onClose}>Karte ansehen <ArrowRight size={18} /></Button>
      </div>
    </div>
  );
}

function ScanMode({ card, onClose }) {
  useEffect(() => {
    const escape = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', escape);
    let lock;
    navigator.wakeLock?.request?.('screen').then((sentinel) => { lock = sentinel; }).catch(() => {});
    return () => { window.removeEventListener('keydown', escape); lock?.release?.(); };
  }, [onClose]);
  return (
    <div className="rc-scanmode" role="dialog" aria-modal="true" aria-label="QR-Code zum Scannen">
      <button type="button" className="rc-scanmode-close" onClick={onClose} aria-label="Schließen" autoFocus><X size={22} /></button>
      <span className="rc-scanmode-shop">{card.shopName}</span>
      <div className="rc-scanmode-code"><QrImage value={card.qrCode} label="Persönlicher QR-Code" /></div>
      <strong>{card.name}</strong>
      <span className="rc-scanmode-rank"><Insignia tier={card.rankIndex} size={14} />{card.rank.name}</span>
      <p>Halte dein Handy dem Team hin. Helligkeit hochdrehen hilft.</p>
    </div>
  );
}

function Ladder({ card, material }) {
  return (
    <ol className="rc-ladder" aria-label="Rangleiter">
      {card.ladder.map((rank, index) => {
        const state = index < card.rankIndex ? 'done' : index === card.rankIndex ? 'current' : 'next';
        return (
          <li key={rank.id} data-state={state} data-material={materialFor(index, card.ladder.length, rank.name)}>
            <span className="rc-ladder-mark"><Insignia tier={index} size={14} /></span>
            <span className="rc-ladder-name">{rank.name}</span>
            {state === 'current' && <span className="rc-ladder-here">Du</span>}
          </li>
        );
      })}
    </ol>
  );
}

export function CustomerCard({ token }) {
  const [card, setCard] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [showLink, setShowLink] = useState(false);
  const [scanning, setScanning] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let latest;
    async function refresh() {
      latest?.abort();
      const active = new AbortController();
      latest = active;
      setError('');
      setBusy(true);
      try {
        const { card } = await api('/public/cards/' + segment(token), { signal: active.signal });
        if (!active.signal.aborted) {
          setCard(card);
          rememberCard(token, card);
        }
      } catch (err) {
        if (err.name === 'AbortError') return;
        if (err.status && err.status < 500) setCard(null);
        setError(err.status === 404 ? 'Dieser Kartenlink ist ungültig oder wurde ersetzt. Dein Shop hilft dir gern weiter.' : err.message);
      } finally {
        if (!active.signal.aborted) setBusy(false);
      }
    }
    refresh();
    const poll = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 15_000);
    api('/wallet/status', { signal: controller.signal }).then(async (status) => {
      let apple = false;
      if (status.apple) {
        const response = await fetch('/assets/apple-wallet-de-v1.svg', { method: 'HEAD', signal: controller.signal }).catch(() => null);
        apple = Boolean(response?.ok && response.headers.get('Content-Type')?.startsWith('image/svg+xml'));
      }
      if (!controller.signal.aborted) setWallet({ apple, google: status.google });
    }).catch((error) => {
      if (error.name !== 'AbortError') setWallet({ apple: false, google: false });
    });
    window.addEventListener('focus', refresh);
    window.addEventListener('rangvio:refresh', refresh);
    return () => {
      controller.abort();
      latest?.abort();
      clearInterval(poll);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('rangvio:refresh', refresh);
    };
  }, [token]);
  const [moment, clearMoment] = useMoments(card, token);
  useEffect(() => {
    if (moment?.kind !== 'stamp') return;
    navigator.vibrate?.([12, 40, 18]);
    const timer = setTimeout(clearMoment, 4200);
    return () => clearTimeout(timer);
  }, [moment]);

  const demo = isDemoView();
  const view = useMemo(() => {
    if (!card) return null;
    const ladder = card.ladder ?? [card.rank];
    const rankIndex = card.rankIndex ?? 0;
    const material = materialFor(rankIndex, ladder.length, card.rank.name);
    const goal = Number(card.rank.pointsRequired);
    const remaining = card.nextRank ? Math.max(0, goal - card.points) : 0;
    const best = [...card.services].sort((a, b) => b.points - a.points)[0];
    const times = best && remaining > 0 ? Math.ceil(remaining / best.points) : 0;
    const benefits = card.services.filter((service) => Number(card.rank.discounts[service.id]) > 0);
    const nextLadder = ladder[rankIndex + 1];
    const upcoming = nextLadder ? card.services.filter((service) => Number(nextLadder.discounts?.[service.id]) > Number(card.rank.discounts[service.id] ?? 0)) : [];
    return { ladder, rankIndex, material, goal, remaining, best, times, benefits, nextLadder, upcoming, progress: card.nextRank ? Math.min(1, card.points / goal) : 1 };
  }, [card]);

  return (
    <CustomerPage demo={demo} shop={card?.shopName}>
      <main id="main" className="rc-main rc-container">
        <Notice>{error}</Notice>
        {!card && busy && <div className="rc-loading"><Loading label="Deine Karte wird geladen …" /></div>}
        {card && view && (
          <div className="rc-layout">
            <section className="rc-hero" aria-label={'Kundenkarte für ' + card.shopName}>
              <CardsSwitch current={token} />
              <header className="rc-greeting">
                <p>{greeting()},</p>
                <h1><em className="serif">{firstName(card.name)}</em><span className="ember">.</span></h1>
                <button type="button" className="rc-refresh" onClick={() => window.dispatchEvent(new Event('rangvio:refresh'))} aria-label="Treuekarte aktualisieren" data-busy={busy || undefined}><RefreshCw size={16} /></button>
              </header>
              <LoyaltyCard brand={card.brand} key={moment?.id} className={moment?.kind === 'stamp' ? 'lc-bump' : ''}
                shop={card.shopName} rank={card.rank.name} material={view.material} tier={view.rankIndex}
                holder={card.name} meta={card.nextRank ? `${pointLabel(card.points)} / ${pointLabel(view.goal)}` : `${pointLabel(card.points)} Pkt.`}>
                {moment?.kind === 'stamp' && <Stamp note="Punkte">+{pointLabel(moment.points)}</Stamp>}
              </LoyaltyCard>
              {moment?.kind === 'stamp' && <p className="rc-toast" role="status">Stempel erhalten. Danke für deinen Besuch!</p>}
              <button type="button" className="rc-qr" onClick={() => setScanning(true)}>
                <span className="rc-qr-code"><QrImage value={card.qrCode} label="Persönlicher QR-Code für den Shop" /></span>
                <span className="rc-qr-copy"><strong>Beim Besuch vorzeigen</strong><small>Tippen für Vollbild zum Scannen</small></span>
                <Maximize2 size={18} aria-hidden="true" />
              </button>
            </section>

            <div className="rc-account">
              <section className="rc-progress" aria-label="Dein Fortschritt">
                <div className="rc-progress-head">
                  <span className="kicker">Dein Weg</span>
                  {card.expiryAt && <small>{card.rank.name} gültig bis {formatDate(card.expiryAt)}</small>}
                </div>
                {card.nextRank ? (
                  <>
                    <h2>Noch <span className="rc-big">{pointLabel(view.remaining)}</span> Punkte bis <em className="serif">{card.nextRank.name}</em>.</h2>
                    {view.times > 0 && <p className="rc-hint">Das sind etwa {view.times}× {view.best.name}.</p>}
                    <div className="rc-meter" role="progressbar" aria-label={'Fortschritt bis ' + card.nextRank.name} aria-valuemin={0} aria-valuemax={view.goal} aria-valuenow={Math.min(view.goal, card.points)}>
                      <i style={{ '--p': view.progress }} />
                      {Array.from({ length: 9 }, (_, index) => <b key={index} style={{ left: `${(index + 1) * 10}%` }} />)}
                    </div>
                  </>
                ) : (
                  <h2>Du bist ganz oben. <em className="serif">{card.rank.name}</em> ist dein Rang.</h2>
                )}
                <Ladder card={{ ...card, ladder: view.ladder, rankIndex: view.rankIndex }} material={view.material} />
              </section>

              <section className="rc-perks" aria-label="Deine Vorteile">
                <span className="kicker">Deine Vorteile</span>
                {view.benefits.length ? (
                  <ul>{view.benefits.map((service) => (
                    <li key={service.id}><span>{service.name}</span><strong>−{pointLabel(card.rank.discounts[service.id])} %</strong></li>
                  ))}</ul>
                ) : <p className="rc-muted">Mit dem nächsten Rang schaltest du deine ersten Rabatte frei.</p>}
                {view.nextLadder && view.upcoming.length > 0 && (
                  <div className="rc-perks-next">
                    <small>In {view.nextLadder.name}</small>
                    <ul>{view.upcoming.map((service) => (
                      <li key={service.id}><span>{service.name}</span><strong>−{pointLabel(view.nextLadder.discounts[service.id])} %</strong></li>
                    ))}</ul>
                  </div>
                )}
              </section>

              <section className="rc-history" aria-label="Deine Besuche">
                <div className="rc-progress-head">
                  <span className="kicker">Deine Besuche</span>
                  <small>{card.activity?.visits ? `${card.activity.visits}× da gewesen` : ''}</small>
                </div>
                {card.activity?.recent?.length ? (
                  <ol>{card.activity.recent.map((entry) => (
                    <li key={entry.bookedAt}>
                      <span className="rc-history-dot" data-up={entry.rankUp ? '' : undefined} />
                      <span><strong>{entry.services.join(' + ')}</strong><small>{relativeDays(entry.bookedAt)}{entry.rankUp && <> · Aufstieg zu {entry.rankUp}</>}</small></span>
                      <b>+{pointLabel(entry.points)}</b>
                    </li>
                  ))}</ol>
                ) : <p className="rc-muted">Dein erster Stempel wartet. Zeig beim nächsten Besuch einfach deinen Code.</p>}
              </section>

              <section className="rc-storage" aria-label="Karte speichern">
                <span className="kicker">Immer dabei</span>
                {wallet && (wallet.apple || wallet.google) && <div className="rc-providers">
                  <WalletLink provider="apple" enabled={wallet.apple} token={token} />
                  <WalletLink provider="google" enabled={wallet.google} token={token} />
                </div>}
                {wallet && !wallet.apple && !wallet.google && <p className="rc-muted">Deine Karte lebt im Browser. Leg sie als Lesezeichen oder auf deinen Home-Bildschirm.</p>}
                <Button variant="outline" className="rc-link-toggle" onClick={() => setShowLink(!showLink)} aria-expanded={showLink}><LockKeyhole size={15} />Kartenlink sichern <ChevronDown size={15} /></Button>
                {showLink && <><p className="rc-muted">Dieser Link ist deine Karte. Teile ihn mit niemandem.</p><CopyField label="Persönlicher Kartenlink" value={location.origin + cardHref(token)} /></>}
                <details className="rc-code-text"><summary>Code als Text</summary><code>{card.qrCode}</code></details>
              </section>
            </div>
          </div>
        )}
        {card && scanning && <ScanMode card={{ ...card, rankIndex: view.rankIndex }} onClose={() => setScanning(false)} />}
        {card && moment?.kind === 'rankup' && <Ascension card={{ ...card, rankIndex: view.rankIndex }} material={view.material} onClose={clearMoment} />}
      </main>
    </CustomerPage>
  );
}
