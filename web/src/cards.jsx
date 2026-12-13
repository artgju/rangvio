import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Layers, QrCode, Trash2 } from 'lucide-react';
import { api, cardHref, demoCustomerHref, pointLabel } from './api.js';
import { Brand, Button, Footer, Loading } from './ui.jsx';
import { LoyaltyCard, materialFor } from './card.jsx';
import { forgetCard, savedCards, updateCards } from './cards-store.js';
import { PREVIEW, link } from './nav.js';
import './cards.css';

export function useSavedCards() {
  const [cards, setCards] = useState(savedCards);
  useEffect(() => {
    const update = () => setCards(savedCards());
    window.addEventListener('rangvio:cards', update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener('rangvio:cards', update);
      window.removeEventListener('storage', update);
    };
  }, []);
  return cards;
}

/** Kleiner Schalter oben auf der Kartenseite: führt zur Kartenmappe, sobald es mehr als eine Karte gibt. */
export function CardsSwitch({ current }) {
  const cards = useSavedCards();
  const others = cards.filter((entry) => entry.token !== current);
  if (!others.length) return null;
  return (
    <a className="cw-switch" href={link('/karten')}>
      <span className="cw-switch-stack" aria-hidden="true">
        {others.slice(0, 3).map((entry) => <i key={entry.token} data-material={materialFor(entry.rankIndex, entry.ranks, entry.rank)} />)}
      </span>
      <Layers size={15} />Meine Karten <b>{cards.length}</b>
    </a>
  );
}

export function CardsHome() {
  const cards = useSavedCards();
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(true);
  const tokens = useMemo(() => cards.map((entry) => entry.token).join(','), [cards.length]);

  useEffect(() => {
    const list = savedCards().map((entry) => entry.token);
    if (!list.length) { setBusy(false); return; }
    const controller = new AbortController();
    api('/public/cards', { method: 'POST', body: { tokens: list }, signal: controller.signal })
      .then(({ cards: fresh }) => updateCards(fresh))
      .catch(() => {})
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [tokens]);

  const sorted = [...cards].sort((a, b) => (b.lastVisitAt ?? '').localeCompare(a.lastVisitAt ?? '') || b.seenAt - a.seenAt);
  const closest = sorted.filter((entry) => entry.goal).map((entry) => ({ ...entry, missing: Math.max(0, entry.goal - entry.points) }))
    .sort((a, b) => a.missing / a.goal - b.missing / b.goal)[0];

  return (
    <div className="rv-customer grain cw-page">
      <header className="rc-masthead"><div className="rc-container"><Brand /><span className="rc-masthead-shop">Meine Karten</span></div></header>
      <main id="main" className="rc-main rc-container cw-main">
        <header className="cw-head">
          <span className="kicker">Deine Kartenmappe</span>
          <h1>{cards.length ? <>{cards.length} {cards.length === 1 ? 'Karte' : 'Karten'}, <em className="serif">ein Ort</em>.</> : <>Noch <em className="serif">leer</em>.</>}</h1>
          {closest && <p className="cw-lede">Am nächsten dran: <strong>{closest.shopName}</strong>. Noch {pointLabel(closest.missing)} Punkte bis {closest.nextRank}.</p>}
          {!cards.length && <p className="cw-lede">Scanne den Rangvio-Code in einem Laden. Jede neue Karte landet automatisch hier, egal wie viele Läden du sammelst.</p>}
        </header>
        {busy && !cards.length && <Loading />}
        {cards.length > 0 && (
          <ol className="cw-stack" data-open={open ? '' : undefined}>
            {sorted.map((entry, index) => {
              const material = materialFor(entry.rankIndex, entry.ranks, entry.rank);
              const isOpen = open === entry.token;
              return (
                <li key={entry.token} className="cw-item" data-open={isOpen ? '' : undefined} style={{ '--i': index }}>
                  <button type="button" className="cw-card-button" onClick={() => setOpen(isOpen ? null : entry.token)} aria-expanded={isOpen} aria-label={`${entry.shopName}, Rang ${entry.rank}`}>
                    <LoyaltyCard brand={entry.brand} shop={entry.shopName} rank={entry.rank} material={material} tier={entry.rankIndex}
                      holder={entry.name} meta={entry.goal ? `${pointLabel(entry.points)} / ${pointLabel(entry.goal)}` : `${pointLabel(entry.points)} Pkt.`} interactive={isOpen} />
                  </button>
                  {isOpen && (
                    <div className="cw-actions">
                      {entry.paused ? <p className="rc-muted">Dieser Laden pausiert sein Treueprogramm gerade.</p>
                        : <p className="rc-muted">{entry.nextRank ? `Noch ${pointLabel(Math.max(0, entry.goal - entry.points))} Punkte bis ${entry.nextRank}.` : `Ganz oben: ${entry.rank}.`}{entry.visits ? ` ${entry.visits}× da gewesen.` : ''}</p>}
                      <div className="cw-buttons">
                        <a className="button primary large" href={cardHref(entry.token)}><QrCode size={18} />Karte öffnen</a>
                        <Button variant="subtle" onClick={() => { if (window.confirm(`Karte von ${entry.shopName} von diesem Gerät entfernen? Die Karte selbst bleibt gültig.`)) { forgetCard(entry.token); setOpen(null); } }}><Trash2 size={16} />Von diesem Gerät entfernen</Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {PREVIEW && (
          <section className="cw-demo">
            <span className="kicker">Vorschau</span>
            <p>Öffne Beispielkarten aus zwei Läden. Sie landen hier in deiner Mappe.</p>
            <div className="cw-buttons">
              <a className="button outline" href={demoCustomerHref('studio-nord')}>Studio Nord <ArrowRight size={16} /></a>
              <a className="button outline" href={demoCustomerHref('kaffeebar-ost')}>Kaffeebar Ost <ArrowRight size={16} /></a>
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
