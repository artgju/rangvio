import React, { useEffect, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Check, ChevronRight, Gift, LockKeyhole, QrCode,
  RefreshCw, ScanLine, Smartphone, Sparkles, Store, Tag, Wallet,
} from 'lucide-react';
import { api, cardHref, formatDate, pointLabel, publicShopPath, segment } from './api.js';
import { Brand, Button, Chip, CopyField, Field, Footer, Loading, Notice, QrImage } from './ui.jsx';

function PublicHeader({ back = false, login = true }) {
  return (
    <header className="public-header">
      <div className="public-header-inner">
        <Brand />
        {back && <a className="quiet-link" href="/"><ArrowLeft size={16} />Zur Startseite</a>}
        {!back && login && <a className="button secondary" href="/app">Für Shops <ArrowRight size={16} /></a>}
      </div>
    </header>
  );
}

export function Landing() {
  return (
    <>
      <PublicHeader />
      <main id="main" className="landing">
        <div className="hero">
          <div className="hero-copy">
            <span className="hero-category"><Store size={16} /> Digitale Treue für Barbershops</span>
            <h1>Gute Schnitte.<br /><span>Treue Kunden.</span></h1>
            <p>Eine digitale Kundenkarte für deinen Barbershop. Deine Kunden sammeln Punkte, steigen im Rang auf und sehen ihre Vorteile direkt am Handy.</p>
            <div className="hero-actions">
              <a href="/app" className="button primary large">Zum Shop-Login <ArrowRight size={19} /></a>
              <a href="#ablauf" className="button outline large">So funktioniert’s</a>
            </div>
          </div>
          <div className="hero-art" aria-label="Vorschau einer digitalen Kundenkarte">
            <span className="hero-orbit orbit-one" /><span className="hero-orbit orbit-two" />
            <div className="hero-phone">
              <div className="hero-phone-bar"><span>9:41</span><span className="hero-phone-island" /></div>
              <div className="hero-phone-body">
                <div className="wallet-caption"><Wallet size={16} /> Meine Kundenkarte</div>
                <div className="hero-wallet">
                  <div className="wallet-top"><span><span className="wallet-mark"><Store size={15} /></span> Studio Nord</span><span className="wallet-tier">Silber</span></div>
                  <div className="wallet-member">Dein Treuepass</div>
                  <div className="wallet-progress-head"><span>Punkte bis Gold</span><strong>6 / 10</strong></div>
                  <div className="wallet-progress"><span style={{ width: '60%' }} /></div>
                </div>
                <div className="hero-code"><QrCode size={51} strokeWidth={1.65} /><span>Im Laden vorzeigen</span></div>
                <span className="hero-phone-foot" />
              </div>
            </div>
            <div className="hero-toast"><span className="success-icon"><Check size={17} /></span><span><strong>3 Punkte gesammelt</strong><small>Für deinen Besuch</small></span></div>
          </div>
        </div>
        <section className="landing-flow" id="ablauf" aria-label="So funktioniert Rangvio">
          <div className="flow-item"><span className="flow-icon"><Smartphone size={22} /></span><div><h2>Karte holen</h2><p>QR-Code im Shop scannen und registrieren.</p></div></div>
          <div className="flow-item"><span className="flow-icon"><ScanLine size={22} /></span><div><h2>Punkte sammeln</h2><p>Karte zeigen. Der Barber bucht den Besuch.</p></div></div>
          <div className="flow-item"><span className="flow-icon"><Gift size={22} /></span><div><h2>Vorteile bekommen</h2><p>Im Rang aufsteigen und Rabatte nutzen.</p></div></div>
        </section>
      </main>
      <Footer />
    </>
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
    <>
      <PublicHeader login={false} />
      <main id="main" className="personal-shell">
        <section className="personal-panel">
          <div className="personal-icon"><Store size={25} /></div>
          {shop && <span className="eyebrow">{shop.name}</span>}
          <h1>Hol dir deine Treuekarte</h1>
          <p>Sammle bei jedem Besuch Punkte und entdecke die Vorteile deines Barbershops.</p>
          {!shop && !error && <Loading />}
          <Notice>{error}</Notice>
          {shop?.active && (
            <form className="stack registration-form" onSubmit={register}>
              <Field label="Vor- und Nachname"><input name="name" autoComplete="name" minLength={2} maxLength={100} required /></Field>
              <Field label="Straße und Hausnummer"><input name="street" autoComplete="address-line1" minLength={2} maxLength={120} required /></Field>
              <Button type="submit" className="full large" busy={busy}>Treuekarte erstellen <ArrowRight size={17} /></Button>
              <div className="data-note"><LockKeyhole size={17} /><span>Dein Name und deine Straße helfen dem Shop, deine Karte wiederherzustellen, falls du den Zugriff verlierst.</span></div>
            </form>
          )}
          {shop && !shop.active && <Notice>Die Registrierung für diesen Shop ist gerade geschlossen.</Notice>}
        </section>
      </main>
      <Footer />
    </>
  );
}

function WalletLink({ provider, enabled, token }) {
  const apple = provider === 'apple';
  const name = apple ? 'Apple Wallet' : 'Google Wallet';
  const asset = `/assets/${provider}-wallet-de-v1.svg`;
  if (!enabled) return <span className="wallet-unavailable">{name} ist derzeit nicht verfügbar.</span>;
  return (
    <a className="wallet-provider" href={`/api/wallet/${provider}/${segment(token)}`}>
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
  const progress = card?.nextRank && goal > 0 ? Math.min(100, Number(card.points) / goal * 100) : 100;

  return (
    <>
      <PublicHeader login={false} />
      <main id="main" className="personal-shell wallet-shell">
        <div className="personal-panel">
          <div className="wallet-heading">
            <div><span className="eyebrow">{card?.shopName || 'Rangvio'}</span><h1>Deine Treuekarte</h1></div>
            <Button variant="outline" className="icon-button" onClick={() => window.dispatchEvent(new Event('rangvio:refresh'))} busy={busy} disabled={!card && busy} aria-label="Treuekarte aktualisieren">{!busy && <RefreshCw size={19} />}</Button>
          </div>
          <Notice>{error}</Notice>
          {!card && busy && <Loading />}
          {card && (
            <>
              <section className="real-wallet" aria-label={'Kundenkarte für ' + card.shopName}>
                <div className="wallet-top"><span><span className="wallet-mark"><Store size={16} /></span>{card.shopName}</span><span className="wallet-tier">{card.rank.name}</span></div>
                <div className="wallet-member">{card.name}</div>
                <div className="wallet-progress-head">
                  <span>{card.nextRank ? `Punkte bis ${card.nextRank.name}` : 'Höchster Rang erreicht'}</span>
                  <strong>{pointLabel(card.points)}{card.nextRank ? ' / ' + pointLabel(goal) : ' Punkte'}</strong>
                </div>
                <div className="wallet-progress" aria-hidden="true"><span style={{ width: progress + '%' }} /></div>
                {card.expiryAt && <div className="wallet-expiry">Rang gültig bis {formatDate(card.expiryAt)}</div>}
              </section>
              <section className="scan-card" aria-label="Persönlicher QR-Code">
                <QrImage value={card.qrCode} label="Persönlicher QR-Code für den Barbershop" />
                <div><strong>Im Shop vorzeigen</strong><span>Dein Barber scannt diesen Code beim Besuch.</span></div>
                <details><summary>Code als Text anzeigen</summary><code>{card.qrCode}</code></details>
              </section>
              {benefits.length > 0 && (
                <section className="benefit-card" aria-label="Deine Vorteile">
                  <h2><Tag size={18} /> Deine Vorteile</h2>
                  {benefits.map((service) => (
                    <div className="benefit-row" key={service.id}><span>{service.name}</span><Chip tone="blue">{pointLabel(card.rank.discounts[service.id])} % Rabatt</Chip></div>
                  ))}
                </section>
              )}
              <section className="wallet-actions" aria-label="Karte speichern">
                {wallet && <div className="wallet-providers">
                  <WalletLink provider="apple" enabled={wallet.apple} token={token} />
                  <WalletLink provider="google" enabled={wallet.google} token={token} />
                </div>}
                {wallet && !wallet.apple && !wallet.google && <p>Deine Karte ist hier im Browser nutzbar.</p>}
                <Button variant="subtle" onClick={() => setShowLink(!showLink)} aria-expanded={showLink}><LockKeyhole size={16} />Persönlichen Kartenlink sichern <ChevronRight size={15} /></Button>
                {showLink && <><p className="fine">Bewahre diesen Link privat auf, um deine Karte erneut zu öffnen.</p><CopyField label="Persönlicher Kartenlink" value={location.origin + cardHref(token)} /></>}
              </section>
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

const demoAccounts = [
  ['Plattformadmin', 'admin@rangvio.test'],
  ['Shopinhaber B', 'inhaber-b@rangvio.test'],
  ['Barber A', 'barber-a@rangvio.test'],
  ['Barber B', 'barber-b@rangvio.test'],
];

export function Login({ session, onSession }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function login(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const loggedIn = await api('/session/login', { method: 'POST', body: { email, password } });
      setPassword('');
      onSession(loggedIn);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PublicHeader back />
      <main id="main" className="personal-shell login-shell">
        <section className="personal-panel">
          <div className="personal-icon"><LockKeyhole size={24} /></div>
          <span className="eyebrow">Rangvio für Shops</span>
          <h1>Willkommen zurück</h1>
          <p>Melde dich an, um deinen Arbeitsbereich zu öffnen.</p>
          <form className="stack" onSubmit={login}>
            <Notice>{error}</Notice>
            <Field label="E-Mail"><input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></Field>
            <Field label="Passwort"><input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></Field>
            <Button type="submit" className="full large" busy={busy}>Anmelden <ArrowRight size={17} /></Button>
          </form>
          {session.demo && (
            <div className="demo-shortcuts">
              <span><Sparkles size={16} /> Lokale Testzugänge</span>
              <div>{demoAccounts.map(([label, value]) => (
                <Button key={value} variant="outline" onClick={() => { setEmail(value); setPassword('Rangvio-Lokal!2026'); }}>{label}</Button>
              ))}</div>
            </div>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
