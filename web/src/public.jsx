import React, { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { api, demoCustomerHref } from './api.js';
import { Brand, Button, Field, Footer, Notice } from './ui.jsx';
import './access.css';

function AccessHeader() {
  return (
    <header className="public-header">
      <div className="public-header-inner">
        <Brand />
        <a className="quiet-link" href="/"><ArrowLeft size={16} />Zur Startseite</a>
      </div>
    </header>
  );
}

export { CustomerCard, Registration } from './customer.jsx';

const demoRoles = { admin: 'Plattformadmin', owner: 'Shopinhaber', barber: 'Barber' };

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
    <div className="access-page" style={{ '--access-art': `url("${import.meta.env.BASE_URL}assets/rangvio-pass.webp")` }}>
      <AccessHeader />
      <main id="main" className="access-main">
        <header className="access-hero">
          <div className="access-frame">
            <h1>Shop-Login<span aria-hidden="true">.</span></h1>
          </div>
        </header>
        <div className="access-frame access-panels">
          <section className="access-signin" aria-labelledby="signin-title">
            <h2 id="signin-title">Team anmelden</h2>
            <p>Öffne deinen Arbeitsbereich mit deinen Zugangsdaten.</p>
            <form className="stack" onSubmit={login}>
              <Notice>{error}</Notice>
              <Field label="E-Mail"><input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></Field>
              <Field label="Passwort"><input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></Field>
              <Button id="shop-login-submit" type="submit" className="full large" busy={busy}>Anmelden <ArrowRight size={17} /></Button>
            </form>
          </section>
          {session.demo && (
            <section className="demo-shortcuts" aria-labelledby="demo-shortcuts-title">
              <h2 id="demo-shortcuts-title">Lokale Testzugänge</h2>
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
            </section>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
