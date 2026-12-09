import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, ArrowUpRight, BadgePercent, BarChart3, Check, KeyRound, Layers3, QrCode, ScanLine, ShieldCheck, Smartphone, WalletCards,
} from 'lucide-react';
import { api } from './api.js';
import { Brand, ProductCredit, QrImage } from './ui.jsx';
import { Insignia, LoyaltyCard, Stamp, materialFor, materialNames } from './card.jsx';
import { LandingDemo, ladder } from './landing-demo.jsx';
import { link } from './nav.js';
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
const shopLoginUrl = staticPreview ? (previewAppUrl ? new URL('/app', previewAppUrl).href : link('/app')) : '/app';
const shopLoginHref = shopLoginUrl;

const industries = [
  { id: 'barber', label: 'Barbershop', shop: 'Studio Nord', services: [{ name: 'Haarschnitt', points: 3 }, { name: 'Bartpflege', points: 2 }, { name: 'Haarwäsche', points: 0.5 }] },
  { id: 'cafe', label: 'Café', shop: 'Kaffeebar Ost', services: [{ name: 'Flat White', points: 1 }, { name: 'Frühstück', points: 2 }, { name: 'Kuchen', points: 1 }] },
  { id: 'beauty', label: 'Beauty', shop: 'Atelier Rosa', services: [{ name: 'Facial', points: 3 }, { name: 'Maniküre', points: 2 }, { name: 'Pflegeprodukt', points: 1 }] },
  { id: 'fitness', label: 'Studio', shop: 'Kraftwerk', services: [{ name: 'Kurs', points: 2 }, { name: 'Personal Training', points: 3 }, { name: 'Shake', points: 0.5 }] },
  { id: 'restaurant', label: 'Restaurant', shop: 'Trattoria Sole', services: [{ name: 'Abendessen', points: 3 }, { name: 'Mittagstisch', points: 2 }, { name: 'Dessert', points: 1 }] },
  { id: 'retail', label: 'Laden', shop: 'Buchladen Mitte', services: [{ name: 'Einkauf', points: 2 }, { name: 'Bestellung', points: 1 }, { name: 'Geschenkservice', points: 1 }] },
];

function useMotionAllowed() {
  const [allowed, setAllowed] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setAllowed(!query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return allowed;
}

/** Blendet Abschnitte beim Scrollen weich ein. */
function useReveal() {
  useEffect(() => {
    const nodes = document.querySelectorAll('[data-reveal]');
    if (!('IntersectionObserver' in window)) { nodes.forEach((node) => node.setAttribute('data-shown', '')); return; }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) { entry.target.setAttribute('data-shown', ''); observer.unobserve(entry.target); }
    }, { threshold: .15, rootMargin: '0px 0px -40px 0px' });
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);
}

function SalesHeader() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  return (
    <header className="ld-header" data-scrolled={scrolled || undefined}>
      <div className="ld-wrap ld-header-inner">
        <Brand />
        <nav aria-label="Hauptnavigation">
          <a href="#momente">So geht’s</a>
          <a href="#demo">Demo</a>
          <a href="#inhaber">Für Inhaber</a>
          <a href="#pakete">Pakete</a>
        </nav>
        <a href={shopLoginHref} className="button outline ld-login">Shop-Login <ArrowUpRight size={16} aria-hidden="true" /></a>
      </div>
    </header>
  );
}

function Hero({ industry, setIndustry, allowMotion, contactUrl }) {
  const [step, setStep] = useState(3);
  useEffect(() => {
    if (!allowMotion) return;
    const timer = setInterval(() => setStep((current) => (current + 1) % ladder.length), 2600);
    return () => clearInterval(timer);
  }, [allowMotion]);
  const material = materialFor(step, ladder.length, ladder[step].name);
  return (
    <section className="ld-hero" aria-labelledby="hero-title">
      <div className="ld-hero-glow" aria-hidden="true" />
      <div className="ld-wrap ld-hero-grid">
        <div className="ld-hero-copy">
          <span className="kicker">Digitale Treuekarte mit Rängen</span>
          <h1 id="hero-title">Aus Kunden werden <em className="serif">Stammgäste</em>.</h1>
          <p className="ld-lede">Rangvio macht aus der Stempelkarte ein Statussymbol. Jeder Besuch ist ein Stempel, jeder Rang ein neues Material auf der Karte. Ohne App, direkt im Handy deiner Kunden.</p>
          <div className="ld-actions">
            <a className="button primary large" href="#demo">Demo ausprobieren <ArrowRight size={18} aria-hidden="true" /></a>
            {contactUrl ? <a className="button outline large" href={contactUrl} rel="noreferrer">Pilot anfragen</a>
              : <a className="button outline large" href="#momente">So funktioniert’s</a>}
          </div>
          <div className="ld-industries" role="tablist" aria-label="Branche wählen">
            <span>Gemacht für</span>
            {industries.map((item) => (
              <button key={item.id} type="button" role="tab" aria-selected={item.id === industry.id} onClick={() => setIndustry(item)}>{item.label}</button>
            ))}
            <span>und jedes Geschäft mit Stammkunden.</span>
          </div>
        </div>
        <div className="ld-hero-stage" aria-label={`Beispielkarte von ${industry.shop} im Rang ${ladder[step].name}`} role="img">
          <div className="ld-orbit" aria-hidden="true"><i /><i /><i /></div>
          <div className="ld-hero-card">
            <LoyaltyCard shop={industry.shop} rank={ladder[step].name} material={material} tier={step} holder="Mika Weber" meta={materialNames[material]}>
              {step === 3 && <Stamp note="Punkte">+3</Stamp>}
            </LoyaltyCard>
          </div>
          <div className="ld-float ld-float-a"><Insignia tier={step} size={14} /><span>Aufstieg zu <strong>{ladder[step].name}</strong></span></div>
          <div className="ld-float ld-float-b"><strong>−15 %</strong><span>auf {industry.services[0].name}</span></div>
        </div>
      </div>
    </section>
  );
}

function Moments({ industry }) {
  return (
    <section className="ld-section ld-moments" id="momente" aria-labelledby="moments-title">
      <div className="ld-wrap">
        <div className="ld-head" data-reveal>
          <span className="kicker">Drei Momente</span>
          <h2 id="moments-title">Kein Plastik. Kein Papier. <em className="serif">Kein Vergessen.</em></h2>
        </div>
        <ol className="ld-moment-list">
          <li data-reveal>
            <span className="ld-num serif">1</span>
            <div className="ld-moment-visual ld-v-poster">
              <span>{industry.shop}</span><strong>Werde <em>Stammgast</em>.</strong>
              <QrImage value={location.origin + '/s/' + industry.id} label="Beispiel-QR-Code" />
            </div>
            <h3>Karte holen</h3>
            <p>Der Gast scannt den Aufsteller an der Kasse. Name, Straße, fertig. Seine Karte wird live geprägt.</p>
          </li>
          <li data-reveal>
            <span className="ld-num serif">2</span>
            <div className="ld-moment-visual">
              <LoyaltyCard shop={industry.shop} rank="Silber" material="silver" tier={2} holder="Mika Weber" meta="6 / 8" interactive={false}>
                <Stamp note="Punkte">+{industry.services[0].points.toLocaleString('de-DE')}</Stamp>
              </LoyaltyCard>
            </div>
            <h3>Stempel bekommen</h3>
            <p>Dein Team scannt, tippt „{industry.services[0].name}“ und stempelt. Der Gast sieht es sofort auf seinem Handy.</p>
          </li>
          <li data-reveal>
            <span className="ld-num serif">3</span>
            <div className="ld-moment-visual">
              <LoyaltyCard shop={industry.shop} rank="Gold" material="gold" tier={3} holder="Mika Weber" meta="Gold" interactive={false} />
            </div>
            <h3>Aufsteigen</h3>
            <p>Neuer Rang, neues Material, neue Rabatte. Ein Moment, den man zeigt. Und der wiederkommen lässt.</p>
          </li>
        </ol>
      </div>
    </section>
  );
}

function Materials() {
  const names = ['graphite', 'bronze', 'silver', 'gold', 'platinum', 'obsidian'];
  return (
    <section className="ld-section ld-materials" aria-labelledby="materials-title">
      <div className="ld-wrap">
        <div className="ld-head" data-reveal>
          <span className="kicker">Die Rangleiter</span>
          <h2 id="materials-title">Status, den man <em className="serif">sieht</em>.</h2>
          <p>Jeder Rang hat sein eigenes Material. Die Karte glänzt, wenn man das Handy neigt. Rabatte sind schön. Gold in der Hand ist schöner.</p>
        </div>
      </div>
      <div className="ld-fan" data-reveal>
        {names.map((material, index) => (
          <div className="ld-fan-card" key={material} style={{ '--i': index }}>
            <LoyaltyCard shop="Dein Shop" rank={materialNames[material]} material={material} tier={Math.min(index, 4)} holder="Stammgast" meta={`Rang ${index + 1}`} />
          </div>
        ))}
      </div>
    </section>
  );
}

function Demo({ industry, setIndustry }) {
  return (
    <section className="ld-section ld-demo-section" id="demo" aria-labelledby="demo-title">
      <div className="ld-wrap">
        <div className="ld-head ld-head-row" data-reveal>
          <div>
            <span className="kicker">Probier es aus</span>
            <h2 id="demo-title">Ein Besuch. <em className="serif">Live.</em></h2>
          </div>
          <div className="ld-switch" role="tablist" aria-label="Branche der Demo">
            {industries.map((item) => (
              <button key={item.id} type="button" role="tab" aria-selected={item.id === industry.id} onClick={() => setIndustry(item)}>{item.label}</button>
            ))}
          </div>
        </div>
        <div data-reveal><LandingDemo industry={industry} /></div>
      </div>
    </section>
  );
}

const features = [
  [ScanLine, 'Scannen in Sekunden', 'Kamera auf, Code lesen, Leistung antippen. Dein Team sieht sofort, wer vor ihm steht und der wievielte Besuch es ist.'],
  [Layers3, 'Deine Ränge, deine Regeln', 'Punkte je Leistung, eigene Rangnamen, Aufstiege und Verfallsfristen. Startklar mit einer Vorlage für deine Branche.'],
  [BadgePercent, 'Rabatte je Rang', 'Gold bekommt 15 % auf den Haarschnitt, Silber 10 % auf den Kaffee. Die Kasse sieht den passenden Rabatt automatisch.'],
  [BarChart3, 'Zahlen, die zählen', 'Mitglieder, Besuche, Stammgäste und Aufstiege. Du siehst, wie deine Treue wächst.'],
  [KeyRound, 'Karte weg? Kein Drama', 'Nach einem kurzen Abgleich vor Ort stellt dein Team eine Ersatzkarte aus. Rang und Punkte bleiben.'],
  [ShieldCheck, 'Datensparsam', 'Nur Name und Straße. Keine App, kein Tracking, keine Werbung. Kartenlinks bleiben privat.'],
];

function Owners() {
  return (
    <section className="ld-section ld-owners" id="inhaber" aria-labelledby="owners-title">
      <div className="ld-wrap">
        <div className="ld-head" data-reveal>
          <span className="kicker">Für Inhaber</span>
          <h2 id="owners-title">Dein Laden. <em className="serif">Deine Regeln.</em></h2>
        </div>
        <div className="ld-features">
          {features.map(([Icon, title, text], index) => (
            <article key={title} data-reveal style={{ '--d': index * 60 + 'ms' }}>
              <span className="section-icon"><Icon size={20} aria-hidden="true" /></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <div className="ld-wallet" data-reveal>
          <Smartphone size={22} aria-hidden="true" />
          <p><strong>Kein Download nötig.</strong> Die Karte öffnet sich im Browser und lässt sich in Apple Wallet und Google Wallet legen, sobald die Anbindung für deinen Shop eingerichtet ist.</p>
          <WalletCards size={22} aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}

function Plans({ contactUrl }) {
  return (
    <section className="ld-section ld-plans" id="pakete" aria-labelledby="plans-title">
      <div className="ld-wrap">
        <div className="ld-head" data-reveal>
          <span className="kicker">Pakete</span>
          <h2 id="plans-title">Klein anfangen. <em className="serif">Groß werden.</em></h2>
        </div>
        <div className="ld-plan-grid">
          <article className="ld-plan" data-reveal>
            <h3>Standard</h3>
            <p>Das komplette Treueprogramm mit bewährter Vorlage für deine Branche.</p>
            <ul>
              {['Digitale Rang-Karte für jeden Gast', 'Scanner und Buchung für dein Team', 'Vier Ränge mit Rabattstaffel', 'QR-Aufsteller zum Ausdrucken', 'Ersatzkarte nach Abgleich'].map((item) => <li key={item}><Check size={16} aria-hidden="true" />{item}</li>)}
            </ul>
          </article>
          <article className="ld-plan ld-plan-hot" data-reveal>
            <span className="ld-plan-badge">Empfohlen</span>
            <h3>Premium</h3>
            <p>Alles aus Standard. Plus volle Kontrolle über dein Programm.</p>
            <ul>
              {['Eigene Leistungen und Punkte', 'Eigene Rangnamen und Stufen', 'Rabatte je Rang und Leistung', 'Verfallsfristen je Rang', 'Selbst pflegen als Inhaber'].map((item) => <li key={item}><Check size={16} aria-hidden="true" />{item}</li>)}
            </ul>
          </article>
        </div>
        <p className="ld-plan-note" data-reveal>Preise besprechen wir im Pilotgespräch.{contactUrl && <> <a href={contactUrl} rel="noreferrer">Jetzt anfragen <ArrowRight size={14} aria-hidden="true" /></a></>}</p>
      </div>
    </section>
  );
}

const questions = [
  { title: 'Brauche ich ein neues Kassensystem?', text: 'Nein. Dein Team bucht Treuepunkte in Rangvio. Bezahlt wird wie gewohnt an deiner Kasse.' },
  { title: 'Müssen meine Kunden eine App installieren?', text: 'Nein. Die Karte öffnet sich direkt im Browser. Ist die Wallet-Anbindung eingerichtet, lässt sie sich auch in Apple Wallet oder Google Wallet speichern.' },
  { title: 'Passt Rangvio zu meiner Branche?', text: 'Wenn deine Kunden wiederkommen sollen: ja. Barbershops, Cafés, Studios, Restaurants, Beauty, Einzelhandel. Du startest mit einer Vorlage für deine Branche und passt sie mit Premium frei an.' },
  { title: 'Wer legt Punkte, Ränge und Rabatte fest?', text: 'Im Standard-Paket startest du mit einer Vorlage. Mit Premium bestimmst du Leistungen, Punkte, Ränge und Rabatte selbst.' },
  { title: 'Was passiert, wenn ein Kunde seine Karte verliert?', text: 'Dein Team stellt nach einem persönlichen Abgleich vor Ort eine Ersatzkarte aus. Rang und Punkte bleiben, die alte Karte wird gesperrt.' },
];

function Questions() {
  return (
    <section className="ld-section ld-faq" aria-labelledby="faq-title">
      <div className="ld-wrap ld-faq-grid">
        <div className="ld-head" data-reveal>
          <span className="kicker">Fragen</span>
          <h2 id="faq-title">Gut zu <em className="serif">wissen</em>.</h2>
        </div>
        <div className="ld-faq-list" data-reveal>
          {questions.map(({ title, text }) => (
            <details key={title}>
              <summary>{title}<span aria-hidden="true" /></summary>
              <p>{text}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Landing() {
  const allowMotion = useMotionAllowed();
  const [industry, setIndustry] = useState(industries[0]);
  const [site, setSite] = useState(() => staticPreview ? {
    pilotContactUrl: publicHttpsUrl(import.meta.env.VITE_PREVIEW_CONTACT_URL)?.href,
  } : {});
  useReveal();
  useEffect(() => {
    if (staticPreview) return;
    const controller = new AbortController();
    api('/site', { signal: controller.signal }).then(setSite).catch(() => {});
    return () => controller.abort();
  }, []);

  return (
    <div className="ld-page grain">
      <SalesHeader />
      <main id="main">
        <Hero industry={industry} setIndustry={setIndustry} allowMotion={allowMotion} contactUrl={site.pilotContactUrl} />
        <Moments industry={industry} />
        <Demo industry={industry} setIndustry={setIndustry} />
        <Materials />
        <Owners />
        <Plans contactUrl={site.pilotContactUrl} />
        <Questions />
        <section className="ld-final" aria-labelledby="final-title">
          <div className="ld-wrap" data-reveal>
            <h2 id="final-title">Mach aus Besuchen <em className="serif">Gewohnheiten</em>.</h2>
            <div className="ld-actions">
              {site.pilotContactUrl ? <a className="button primary large" href={site.pilotContactUrl} rel="noreferrer">Pilotgespräch anfragen <ArrowRight size={18} aria-hidden="true" /></a>
                : <a className="button primary large" href="#demo">Demo ausprobieren <ArrowRight size={18} aria-hidden="true" /></a>}
              <a className="button outline large" href={shopLoginHref}>Shop-Login</a>
            </div>
            {staticPreview && !previewAppUrl && <p className="fine">Vorschau: Shop-Login und Kundenkarte laufen hier mit Beispieldaten direkt im Browser.</p>}
          </div>
        </section>
      </main>
      <footer className="ld-footer">
        <div className="ld-wrap ld-footer-inner">
          <div className="footer-identity"><Brand /><ProductCredit design /></div>
          <nav aria-label="Weitere Links">
            {site.privacyUrl && <a href={site.privacyUrl} rel="noreferrer">Datenschutz</a>}
            {site.imprintUrl && <a href={site.imprintUrl} rel="noreferrer">Impressum</a>}
            <a href="#demo">Demo</a>
            <a href={shopLoginHref}>Shop-Login</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
