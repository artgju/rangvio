import React, { useEffect, useState } from 'react';
import {
  ArrowLeft, ArrowRight, ChevronDown, LockKeyhole, RefreshCw, ScanLine, Store, WalletCards,
} from 'lucide-react';
import { api, cardHref, formatDate, pointLabel, publicShopPath, segment } from './api.js';
import { Brand, Button, CopyField, Field, Footer, Loading, Notice, QrImage } from './ui.jsx';
import './customer.css';

function CustomerPage({ demo = false, children }) {
  return (
    <div className="rv-customer">
      <header className="rc-masthead">
        <div className="rc-container">
          <Brand />
          {demo && <a className="rc-demo-back" href="/app"><ArrowLeft size={15} />Lokale Zugänge</a>}
        </div>
      </header>
      {children}
      <Footer />
    </div>
  );
}

function PassFace({ shop, rank, member }) {
  return (
    <div className={'rc-face' + (rank ? '' : ' rc-face-invite')}>
      <div className="rc-face-art" aria-hidden="true" />
      <div className="rc-face-top">
        <span className="rc-issuer"><Store size={16} aria-hidden="true" />{shop}</span>
        <WalletCards size={22} strokeWidth={1.5} aria-hidden="true" />
      </div>
      <div className="rc-face-title">
        <span className="rc-label">{rank ? 'Dein Rang' : 'Deine digitale'}</span>
        <strong className={rank?.length > 14 ? 'rc-long-rank' : undefined}>{rank || 'Treuekarte'}</strong>
      </div>
      {member && <div className="rc-holder"><span className="rc-label">Karteninhaber</span><strong>{member}</strong></div>}
    </div>
  );
}

export function Registration({ slug }) {
  const [shop, setShop] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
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
    <CustomerPage>
      <main id="main" className="rc-main rc-container rc-enroll">
        {shop && <div className="rc-invitation" aria-hidden="true"><PassFace shop={shop.name} /></div>}
        <section className="rc-form-section">
          {shop && <span className="rc-kicker">{shop.name}</span>}
          <h1>Hol dir deine Karte<span aria-hidden="true">.</span></h1>
          <p>Sammle bei deinen Besuchen Punkte und schalte neue Ränge frei.</p>
          {!shop && !error && <Loading />}
          <Notice>{error}</Notice>
          {shop?.active && (
            <form className="rc-register-form" onSubmit={register}>
              <Field label="Vor- und Nachname"><input name="name" autoComplete="name" minLength={2} maxLength={100} required /></Field>
              <Field label="Straße und Hausnummer"><input name="street" autoComplete="address-line1" minLength={2} maxLength={120} required /></Field>
              <Button type="submit" className="full large" busy={busy}>Treuekarte erstellen <ArrowRight size={17} /></Button>
              <p className="rc-data-note"><LockKeyhole size={16} /><span>Mit deinem Namen und deiner Straße kann dein Shop die Karte wiederherstellen.</span></p>
            </form>
          )}
          {shop && !shop.active && <Notice>Die Registrierung für diesen Shop ist gerade geschlossen.</Notice>}
        </section>
      </main>
    </CustomerPage>
  );
}

function WalletLink({ provider, enabled, token }) {
  const apple = provider === 'apple';
  const name = apple ? 'Apple Wallet' : 'Google Wallet';
  const asset = `/assets/${provider}-wallet-de-v1.svg`;
  if (!enabled) return null;
  return (
    <a className="rc-provider" href={`/api/wallet/${provider}/${segment(token)}`}>
      <img src={asset} alt={`Zu ${name} hinzufügen`} />
    </a>
  );
}

export function CustomerCard({ token }) {
  const [card, setCard] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [showLink, setShowLink] = useState(false);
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
        if (!active.signal.aborted) setCard(card);
      } catch (err) {
        if (err.name === 'AbortError') return;
        if (err.status && err.status < 500) setCard(null);
        setError(err.status === 404 ? 'Dieser Kartenlink ist ungültig oder wurde ersetzt. Dein Barbershop kann dir weiterhelfen.' : err.message);
      } finally {
        if (!active.signal.aborted) setBusy(false);
      }
    }
    refresh();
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
      window.removeEventListener('focus', refresh);
      window.removeEventListener('rangvio:refresh', refresh);
    };
  }, [token]);
  const benefits = card?.services.filter((service) => service.active && Number(card.rank.discounts[service.id]) > 0);
  const goal = Number(card?.rank.pointsRequired);
  const demo = new URLSearchParams(location.search).get('demo') === '1';

  return (
    <CustomerPage demo={demo}>
      <main id="main" className="rc-main rc-container">
        <header className="rc-heading">
          <h1>Deine Karte<span aria-hidden="true">.</span></h1>
          <Button variant="outline" className="rc-refresh" onClick={() => window.dispatchEvent(new Event('rangvio:refresh'))} busy={busy} aria-label="Treuekarte aktualisieren">{!busy && <RefreshCw size={16} />}<span>Aktualisieren</span></Button>
        </header>
        <Notice>{error}</Notice>
        {!card && busy && <Loading />}
        {card && (
          <div className="rc-layout">
            <section className="rc-ticket" aria-label={'Kundenkarte für ' + card.shopName}>
              <PassFace shop={card.shopName} rank={card.rank.name} member={card.name} />
              <div className="rc-stub">
                <div className="rc-stub-info">
                  <ScanLine size={24} aria-hidden="true" />
                  <h2>Im Shop<br />vorzeigen</h2>
                  <details>
                    <summary>Code als Text</summary><code>{card.qrCode}</code>
                  </details>
                </div>
                <QrImage value={card.qrCode} label="Persönlicher QR-Code für den Barbershop" />
              </div>
            </section>
            <div className="rc-account">
              <section className="rc-points" aria-label="Dein Punktestand">
                <h2 className="rc-kicker">Dein Punktestand</h2>
                <div className="rc-tally"><strong>{pointLabel(card.points)}</strong><span>{card.nextRank ? 'von ' + pointLabel(goal) + ' Punkten' : 'Punkte'}</span></div>
                {card.nextRank && <progress aria-label={'Fortschritt bis ' + card.nextRank.name} max={goal} value={Math.min(goal, card.points)} />}
                <p>{card.nextRank ? <>Nächster Rang <strong>{card.nextRank.name}</strong></> : 'Höchster Rang erreicht'}</p>
                {card.expiryAt && <small>Rang gültig bis {formatDate(card.expiryAt)}</small>}
              </section>
              {benefits.length > 0 && (
                <section className="rc-benefits" aria-label="Deine Rabatte">
                  <h2 className="rc-kicker">Deine Rabatte</h2>
                  {benefits.map((service) => (
                    <div className="rc-benefit" key={service.id}><span>{service.name}</span><strong>{pointLabel(card.rank.discounts[service.id])} %</strong></div>
                  ))}
                </section>
              )}
              <section className="rc-storage" aria-label="Karte speichern">
                <h2 className="rc-kicker">Karte speichern</h2>
                {wallet && (wallet.apple || wallet.google) && <div className="rc-providers">
                  <WalletLink provider="apple" enabled={wallet.apple} token={token} />
                  <WalletLink provider="google" enabled={wallet.google} token={token} />
                </div>}
                {wallet && !wallet.apple && !wallet.google && <p>Deine Karte öffnet sich im Browser. Speichere den Link für deinen nächsten Besuch.</p>}
                <Button variant="outline" className="rc-link-toggle" onClick={() => setShowLink(!showLink)} aria-expanded={showLink}><LockKeyhole size={16} />Kartenlink sichern <ChevronDown size={15} /></Button>
                {showLink && <><p>Bewahre deinen persönlichen Kartenlink privat auf.</p><CopyField label="Persönlicher Kartenlink" value={location.origin + cardHref(token)} /></>}
              </section>
            </div>
          </div>
        )}
      </main>
    </CustomerPage>
  );
}
