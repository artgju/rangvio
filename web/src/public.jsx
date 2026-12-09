import React, { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { api, demoCustomerHref } from './api.js';
import { PREVIEW, link } from './nav.js';
import { Brand, Button, Field, Footer, Notice } from './ui.jsx';
import { LoyaltyCard } from './card.jsx';
import './access.css';

function AccessHeader() {
  return (
    <header className="public-header">
      <div className="public-header-inner">
        <Brand />
        <a className="quiet-link" href={link('/')}><ArrowLeft size={16} />Zur Startseite</a>
      </div>
    </header>
  );
}

export { CustomerCard, Registration } from './customer.jsx';

const demoRoles = { admin: 'Plattform', owner: 'Inhaber', barber: 'Team' };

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
    <div className="access-page grain">
      <AccessHeader />
      <main id="main" className="access-main">
        <div className="access-stage" aria-hidden="true">
          <div className="access-deck">
            <LoyaltyCard className="access-card access-card-3" shop="Dein Shop" rank="Gold" material="gold" tier={3} holder="Stammgast" meta="Nr. 0412" interactive={false} />
            <LoyaltyCard className="access-card access-card-2" shop="Dein Shop" rank="Silber" material="silver" tier={2} holder="Stammgast" meta="Nr. 0388" interactive={false} />
            <LoyaltyCard className="access-card access-card-1" shop="Dein Shop" rank="Obsidian" material="obsidian" tier={4} holder="Stammgast" meta="Nr. 0001" />
          </div>
          <p className="access-quote">„Jeder Besuch <em className="serif">zählt</em>.“</p>
        </div>
        <div className="access-panels">
          <section className="access-signin" aria-labelledby="signin-title">
            <span className="kicker">Shop-Login</span>
            <h1 id="signin-title">Willkommen <em className="serif">zurück</em>.</h1>
            <p>Für Inhaber und Team. Melde dich an und leg los.</p>
            <form className="stack" onSubmit={login}>
              <Notice>{error}</Notice>
              <Field label="E-Mail"><input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></Field>
              <Field label="Passwort"><input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></Field>
              <Button id="shop-login-submit" type="submit" className="full large" busy={busy}>Anmelden <ArrowRight size={17} /></Button>
            </form>
          </section>
          {session.demo && (
            <section className="demo-shortcuts" aria-labelledby="demo-shortcuts-title">
              <h2 id="demo-shortcuts-title">{PREVIEW ? 'Vorschau mit Beispieldaten' : 'Lokale Testzugänge'}</h2>
              <h3>Als Kunde</h3>
              {session.demoCustomerShops?.length ? <div className="demo-customer-links">
                {session.demoCustomerShops.map((shop) => (
                  <a key={shop.slug} className="demo-customer-link" href={demoCustomerHref(shop.slug)} aria-label={shop.name + ' · Kundenkarte öffnen'}>
                    <span><strong>{shop.name}</strong><span>Kundenkarte öffnen</span></span><ArrowRight size={20} aria-hidden="true" />
                  </a>
                ))}
              </div> : <p>Aktuell ist kein lokales Treueprogramm aktiv.</p>}
              <h3>Als Team</h3>
              <div className="demo-staff-links">{session.demoAccounts?.map((account) => (
                <Button key={account.email} variant="outline" onClick={() => {
                  setEmail(account.email);
                  setPassword('Rangvio-Lokal!2026');
                  document.getElementById('shop-login-submit')?.focus();
                }}>
                  {account.shopName ? `${account.shopName} · ${demoRoles[account.role]}` : demoRoles[account.role]}
                </Button>
              ))}</div>
              <p>Wähle einen Teamzugang und bestätige mit „Anmelden“.</p>
              {PREVIEW && <Button variant="subtle" onClick={async () => { (await import('./mock.js')).resetPreview(); location.reload(); }}>Beispieldaten zurücksetzen</Button>}
            </section>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
