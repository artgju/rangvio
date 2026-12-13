import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LogOut } from 'lucide-react';
import { api, cardHref, segment } from './api.js';
import { Brand, Button, Chip, Footer, Loading, Notice } from './ui.jsx';
import { CustomerCard, Login, Registration } from './public.jsx';
import { Landing } from './landing.jsx';
import { Management } from './admin.jsx';
import { Barber } from './barber.jsx';
import { CardsHome } from './cards.jsx';
import { PREVIEW, currentPath, link } from './nav.js';
import './style.css';

const roles = { admin: 'Plattform', owner: 'Inhaber', barber: 'Team' };

function Workspace({ session, setSession }) {
  const [shops, setShops] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api('/shops', { signal: controller.signal })
      .then(({ shops }) => setShops(shops))
      .catch((err) => { if (err.name !== 'AbortError') setError(err.message); });
    return () => controller.abort();
  }, [session.user.id]);

  function updateShop(shop) {
    setShops((current) => current.some((item) => item.id === shop.id)
      ? current.map((item) => item.id === shop.id ? shop : item)
      : [...current, shop]);
  }

  async function logout() {
    setBusy(true);
    setError('');
    try {
      const signedOut = await api('/session/logout', { method: 'POST', body: {} });
      setSession({ ...session, ...signedOut, user: null });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const barber = session.user.role === 'barber';
  return (
    <div className="workspace">
      <header className="workspace-header">
        <Brand href={link('/app')} />
        <div className="session-bar">
          <Chip tone="blue">{roles[session.user.role]}</Chip>
          <span className="account-email" title={session.user.email}>{session.user.email}</span>
          <Button variant="outline" onClick={logout} busy={busy}><LogOut size={16} /><span>Abmelden</span></Button>
        </div>
      </header>
      {error && <div className="workspace-notice"><Notice>{error}</Notice></div>}
      {shops === null && !error && <main id="main" className="workspace-notice"><Loading /></main>}
      {shops !== null && (barber
        ? shops[0] ? <Barber shop={shops[0]} platformActive={session.platformActive} demo={session.demo} /> :
          <main id="main" className="workspace-notice"><Notice>Deinem Zugang ist kein Shop zugewiesen.</Notice></main>
        : <Management session={session} shops={shops} onShopChange={updateShop} onPlatformChange={(platformActive) => setSession((current) => ({ ...current, platformActive }))} />)}
      <Footer />
    </div>
  );
}

function Application() {
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api('/session', { signal: controller.signal }).then(setSession).catch((err) => {
      if (err.name !== 'AbortError') setError(err.message);
    });
    return () => controller.abort();
  }, []);
  if (!session) {
    return <><header className="public-header"><div className="public-header-inner"><Brand /></div></header><main id="main" className="personal-shell"><div className="personal-panel">{error ? <><Notice>{error}</Notice><Button variant="outline" onClick={() => location.reload()}>Erneut versuchen</Button></> : <Loading />}</div></main><Footer /></>;
  }
  return session.user ? <Workspace session={session} setSession={setSession} /> : <Login session={session} onSession={setSession} />;
}

function NotFound() {
  return <><header className="public-header"><div className="public-header-inner"><Brand /></div></header><main id="main" className="personal-shell"><section className="personal-panel"><h1>Seite nicht gefunden</h1><p>Überprüfe den Link oder kehre zur Startseite zurück.</p><a href={link('/')} className="button primary">Zur Startseite</a></section></main><Footer /></>;
}

function DemoCustomer({ slug }) {
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api('/demo/shops/' + segment(slug) + '/card', { method: 'POST', body: {}, signal: controller.signal })
      .then(({ card }) => {
        if (!controller.signal.aborted) location.replace(cardHref(card.token, { demo: true }));
      })
      .catch((err) => { if (err.name !== 'AbortError') setError(err.message); });
    return () => controller.abort();
  }, [slug]);
  return (
    <><header className="public-header"><div className="public-header-inner"><Brand /></div></header>
      <main id="main" className="personal-shell"><section className="personal-panel">
        {error ? <><h1>Kundenansicht</h1><Notice>{error}</Notice><a className="button secondary" href={link('/app')}>Zur Zugangsauswahl</a></>
          : <Loading label="Kundenkarte wird geöffnet …" />}
      </section></main><Footer /></>
  );
}

function useLocationPath() {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    if (!PREVIEW) return;
    const update = () => {
      const next = currentPath();
      setPath((current) => {
        if (current !== next) window.scrollTo(0, 0);
        return next;
      });
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return path;
}

function Route() {
  const path = useLocationPath();
  try {
    const [section, key, ...rest] = path.split('/').filter(Boolean).map(decodeURIComponent);
    if (!section) return <Landing />;
    if (rest.length === 0 && section === 's' && key) return <Registration slug={key} />;
    if (rest.length === 0 && section === 'c' && key) return <CustomerCard token={key} />;
    if (section === 'demo' && key === 'kunde' && rest.length === 1) return <DemoCustomer slug={rest[0]} />;
    if (section === 'app' && key === undefined) return <Application />;
    if (section === 'karten' && key === undefined) return <CardsHome />;
  } catch {
    return <NotFound />;
  }
  return <NotFound />;
}

createRoot(document.getElementById('root')).render(
  <><a href="#main" className="skip-link">Zum Inhalt</a><Route /></>,
);
