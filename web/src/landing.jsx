import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowRight, Check, ChevronDown, LogIn, QrCode, ScanLine, Scissors, Settings2, Smartphone, TrendingUp } from 'lucide-react';
import { api } from './api.js';
import { Brand, ProductCredit } from './ui.jsx';
import { LandingDemo } from './landing-demo.jsx';
import './landing.css';

const staticPreview = import.meta.env.MODE === 'sales-preview';

function publicHttpsUrl(value) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url;
  } catch {
    return undefined;
  }
}

const previewAppUrl = publicHttpsUrl(import.meta.env.VITE_PREVIEW_APP_URL);
const shopLoginUrl = staticPreview ? (previewAppUrl && new URL('/app', previewAppUrl).href) : '/app';
const shopLoginHref = shopLoginUrl || '#shop-login';

const flow = [
  { Icon: QrCode, title: 'Karte holen', text: 'Der Kunde scannt den QR-Code im Laden und erstellt seine persönliche Treuekarte.' },
  { Icon: ScanLine, title: 'Besuch buchen', text: 'Der Barber scannt die Kundenkarte, wählt die Leistung und bestätigt die Punkte.' },
  { Icon: TrendingUp, title: 'Vorteile nutzen', text: 'Die Karte zeigt den neuen Punktestand, den Rang und die passenden Rabatte.' },
];

const questions = [
  { title: 'Brauche ich ein neues Kassensystem?', text: 'Dein Team bucht Treuepunkte in Rangvio. Bezahlt und abgerechnet wird wie gewohnt an deiner Kasse.' },
  { title: 'Müssen meine Kunden eine App installieren?', text: 'Die Treuekarte öffnet sich direkt im Browser. Wenn die Wallet-Anbindung für deinen Shop eingerichtet ist, lässt sie sich auch in Apple Wallet oder Google Wallet speichern.' },
  { title: 'Wer legt Punkte, Ränge und Rabatte fest?', text: 'Im Standard-Paket startest du mit einer Vorlage. Im Premium-Paket lassen sich Leistungen, Punkte, Ränge und Rabatte anpassen. Mit der entsprechenden Freigabe kannst du das als Inhaber selbst pflegen.' },
  { title: 'Was passiert, wenn ein Kunde seine Karte verliert?', text: 'Dein Team kann nach einem persönlichen Identitätsabgleich eine Ersatzkarte ausstellen. Rang und Punkte bleiben erhalten und die frühere Karte wird gesperrt.' },
];

function SalesHeader() {
  return (
    <header className="sales-header">
      <div className="sales-wrap sales-header-inner">
        <Brand />
        <nav aria-label="Rangvio entdecken" className="sales-nav">
          <a href="#ablauf">So funktioniert’s</a>
          <a href="#demo">Produktdemo</a>
          <a href="#programm">Für deinen Shop</a>
        </nav>
        <a href={shopLoginHref} className="sales-login"><LogIn size={17} aria-hidden="true" /> Shop-Login</a>
      </div>
    </header>
  );
}

function SalesHero() {
  return (
    <section className="sales-wrap sales-hero" aria-labelledby="sales-title">
      <div className="sales-hero-copy">
        <p className="sales-kicker"><span /> Kundenbindung für Barbershops</p>
        <h1 id="sales-title">Aus Besuchern werden <em>Stammkunden.</em></h1>
        <p className="sales-intro">Die digitale Treuekarte für deinen Barbershop. Dein Team scannt die Karte und bucht Punkte. Du bestimmst, welche Vorteile deine Stammkunden bekommen.</p>
        <div className="sales-actions">
          <a className="sales-button sales-primary" href="#demo">Demo ausprobieren <ArrowRight size={20} aria-hidden="true" /></a>
          <a className="sales-button sales-secondary" href="#ablauf">Ablauf ansehen <ArrowDown size={17} aria-hidden="true" /></a>
        </div>
        <ul className="sales-quickfacts" aria-label="Voraussetzungen">
          <li><Smartphone size={17} aria-hidden="true" /> Karte direkt am Handy</li>
          <li><Check size={17} aria-hidden="true" /> Kasse bleibt wie sie ist</li>
        </ul>
      </div>
      <figure className="sales-hero-visual">
        <img src={`${import.meta.env.BASE_URL}assets/rangvio-shop-urban.webp`} width="1728" height="1152" fetchPriority="high" alt="Ein Barber mit langem Bart scannt den QR-Code auf dem Handy seines Kunden." />
        <figcaption className="sales-booking-preview">
          <span className="sales-booking-icon"><Check size={23} aria-hidden="true" /></span>
          <span><small>Besuch gebucht</small><strong>Haarschnitt</strong></span>
          <strong className="sales-booking-points">+4 Punkte</strong>
        </figcaption>
      </figure>
    </section>
  );
}

function SalesFlow() {
  return (
    <section className="sales-flow" id="ablauf" aria-labelledby="sales-flow-title">
      <div className="sales-wrap">
        <h2 id="sales-flow-title">So läuft ein Besuch ab</h2>
        <ol className="sales-flow-grid">
          {flow.map(({ Icon, title, text }, index) => (
            <li key={title}>
              <span className="sales-flow-icon"><Icon size={24} aria-hidden="true" /></span>
              <div><h3><span>{index + 1}.</span> {title}</h3><p>{text}</p></div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Program() {
  return (
    <section className="sales-program" id="programm" aria-labelledby="sales-program-title">
      <div className="sales-wrap sales-program-grid">
        <div className="sales-program-copy">
          <p className="sales-kicker"><span /> Für deinen Shop</p>
          <h2 id="sales-program-title">Dein Laden.<br />Dein Treueprogramm.</h2>
          <p>Starte mit festen Regeln aus der Standardvorlage. Mit Premium bestimmst du, welche Leistungen Punkte bringen und welche Vorteile jeder Rang bietet.</p>
          <ul>
            <li><Scissors size={19} aria-hidden="true" /><span>Punkte pro Leistung, vom Barttrimmen bis zum Komplettservice</span></li>
            <li><TrendingUp size={19} aria-hidden="true" /><span>Eigene Rangnamen, Schwellen und Verfallsfristen</span></li>
            <li><Settings2 size={19} aria-hidden="true" /><span>Rabatte je Rang und Leistung</span></li>
          </ul>
          {!shopLoginUrl && (
            <aside className="sales-login-status" id="shop-login" aria-labelledby="shop-login-title">
              <h3 id="shop-login-title">Shop-Login</h3>
              <p>Der Online-Zugang ist noch nicht freigeschaltet. In der <a href="#demo">Produktdemo</a> kannst du den Ablauf schon ausprobieren.</p>
            </aside>
          )}
        </div>
        <div className="sales-rules" aria-label="Beispiel für die Regeln eines Barbershops">
          <div className="sales-rules-head">
            <span className="sales-rules-icon"><Settings2 size={23} aria-hidden="true" /></span>
            <div><small>Beispiel · Studio Nord</small><h3>Bonusprogramm</h3></div>
          </div>
          <div className="sales-rules-table">
            <div className="sales-rule sales-rule-heading"><span>Leistung</span><span>Punkte pro Besuch</span></div>
            <div className="sales-rule"><span>Haarschnitt</span><strong>+4 Punkte</strong></div>
            <div className="sales-rule"><span>Bartpflege</span><strong>+2 Punkte</strong></div>
            <div className="sales-rule"><span>Haarschnitt &amp; Bart</span><strong>+6 Punkte</strong></div>
          </div>
          <div className="sales-rank-example"><span className="sales-rank-label">Gold</span><div><strong>10 % auf den Haarschnitt</strong><small>Ein Beispiel für einen Rangvorteil</small></div></div>
        </div>
      </div>
    </section>
  );
}

function Questions() {
  return (
    <section className="sales-wrap sales-questions" aria-labelledby="sales-faq-title">
      <h2 id="sales-faq-title">Gut zu wissen</h2>
      <div>
        {questions.map(({ title, text }) => (
          <details key={title}>
            <summary>{title}<ChevronDown size={20} aria-hidden="true" /></summary>
            <p>{text}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function Landing() {
  const [site, setSite] = useState(() => staticPreview ? {
    pilotContactUrl: publicHttpsUrl(import.meta.env.VITE_PREVIEW_CONTACT_URL)?.href,
  } : {});

  useEffect(() => {
    if (staticPreview) return;
    const controller = new AbortController();
    api('/site', { signal: controller.signal }).then(setSite).catch(() => {});
    return () => controller.abort();
  }, []);

  return (
    <div className="sales-page">
      <SalesHeader />
      <main id="main">
        <SalesHero />
        <SalesFlow />
        <LandingDemo />
        <Program />
        <Questions />
        {site.pilotContactUrl && (
          <section className="sales-wrap sales-contact" aria-labelledby="sales-contact-title">
            <div>
              <h2 id="sales-contact-title">Rangvio in deinem Shop ausprobieren?</h2>
              <p>Wir besprechen, wie dein Treueprogramm aussehen kann und wie der Start im Laden abläuft.</p>
            </div>
            <a className="sales-button sales-primary" href={site.pilotContactUrl} rel="noreferrer">Pilotgespräch anfragen <ArrowRight size={20} aria-hidden="true" /></a>
          </section>
        )}
      </main>
      <footer className="sales-footer">
        <div className="sales-wrap sales-footer-inner">
          <div className="footer-identity"><Brand /><ProductCredit design /></div>
          <nav aria-label="Weitere Informationen">
            {site.privacyUrl && <a href={site.privacyUrl} rel="noreferrer">Datenschutz</a>}
            {site.imprintUrl && <a href={site.imprintUrl} rel="noreferrer">Impressum</a>}
            <a href="#demo">Produktdemo</a>
            <a href={shopLoginHref}>Shop-Login</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
