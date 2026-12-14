import React, { useEffect, useState } from 'react';
import {
  ArrowRight, Check, Layers, LockKeyhole, MapPinOff, Minus, KeyRound, Smartphone, UserRound, WalletCards,
} from 'lucide-react';
import { api } from './api.js';
import { Brand, ProductCredit, QrImage } from './ui.jsx';
import { LoyaltyCard, Stamp, materialNames } from './card.jsx';
import { LandingDemo } from './landing-demo.jsx';
import { BrandShowcase, CardStack, Cockpit, HeroStage, Nearby } from './landing-features.jsx';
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

function publicEmail(value) {
  return typeof value === 'string' && /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(value) ? value : undefined;
}

const previewAppUrl = publicHttpsUrl(import.meta.env.VITE_PREVIEW_APP_URL);
const shopLoginHref = staticPreview ? (previewAppUrl ? new URL('/app', previewAppUrl).href : link('/app')) : '/app';
/** In der statischen Vorschau führt der Login in die Inhaber-Demo mit Beispieldaten. */
const loginLabel = staticPreview && !previewAppUrl ? 'Inhaber-Demo' : 'Login';

const industries = [
  { id: 'barber', label: 'Barbershop', shop: 'Studio Nord', services: [{ name: 'Haarschnitt', points: 3 }, { name: 'Bartpflege', points: 2 }, { name: 'Haarwäsche', points: 1 }] },
  { id: 'cafe', label: 'Café', shop: 'Kaffeebar Ost', services: [{ name: 'Flat White', points: 1 }, { name: 'Frühstück', points: 2 }, { name: 'Kuchen', points: 1 }] },
  { id: 'beauty', label: 'Beauty', shop: 'Atelier Rosa', services: [{ name: 'Facial', points: 3 }, { name: 'Maniküre', points: 2 }, { name: 'Pflege', points: 1 }] },
  { id: 'fitness', label: 'Studio', shop: 'Kraftwerk', services: [{ name: 'Kurs', points: 2 }, { name: 'Training', points: 3 }, { name: 'Shake', points: 1 }] },
  { id: 'restaurant', label: 'Restaurant', shop: 'Trattoria Sole', services: [{ name: 'Abendessen', points: 3 }, { name: 'Mittagstisch', points: 2 }, { name: 'Dessert', points: 1 }] },
  { id: 'retail', label: 'Laden', shop: 'Buchladen Mitte', services: [{ name: 'Einkauf', points: 2 }, { name: 'Bestellung', points: 1 }, { name: 'Geschenk', points: 1 }] },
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

/** Blendet Abschnitte beim Scrollen weich ein. Ohne Script bleibt alles sichtbar (siehe .ld-js in landing.css). */
function useReveal() {
  useEffect(() => {
    document.documentElement.classList.add('ld-js');
    const nodes = document.querySelectorAll('[data-reveal]');
    if (!('IntersectionObserver' in window)) { nodes.forEach((node) => node.setAttribute('data-shown', '')); return; }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) { entry.target.setAttribute('data-shown', ''); observer.unobserve(entry.target); }
    }, { threshold: .12, rootMargin: '0px 0px -40px 0px' });
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);
}

/** Zeigt die mobile Leiste „Pilot anfragen“, sobald der Hero verlassen ist und der Kontakt noch nicht sichtbar ist. */
function useStickyCta() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const update = () => {
      const contact = document.getElementById('kontakt');
      const pastHero = window.scrollY > window.innerHeight * .8;
      const atContact = contact ? contact.getBoundingClientRect().top < window.innerHeight : false;
      setVisible(pastHero && !atContact);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  return visible;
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
          <a href="#ablauf">So geht’s</a>
          <a href="#auswertung">Funktionen</a>
          <a href="#pakete">Pakete</a>
          <a href="#fragen">Fragen</a>
        </nav>
        <div className="ld-header-actions">
          <a href={shopLoginHref} className="ld-login">{loginLabel}</a>
          <a href="#kontakt" className="button primary">Pilot anfragen</a>
        </div>
      </div>
    </header>
  );
}

function Hero({ allowMotion }) {
  return (
    <section className="ld-hero" aria-labelledby="hero-title">
      <div className="ld-hero-glow" aria-hidden="true" />
      <div className="ld-wrap ld-hero-grid">
        <div className="ld-hero-copy">
          <span className="ld-eyebrow">Digitale Treuekarte für Apple und Google Wallet</span>
          <h1 id="hero-title">Deine Kunden kommen <em className="serif">öfter</em> wieder.</h1>
          <p className="ld-lede">Rangvio ersetzt die Stempelkarte durch eine Karte mit Rängen im Handy deiner Kunden. Je öfter sie kommen, desto höher steigen sie auf und desto mehr Vorteile bekommen sie. Du siehst, wer wiederkommt und wen du zurückholen solltest.</p>
          <div className="ld-actions">
            <a className="button primary large" href="#kontakt">Kostenloses Pilotgespräch <ArrowRight size={18} aria-hidden="true" /></a>
            <a className="button outline large" href="#demo">Demo ansehen</a>
          </div>
          <ul className="ld-hero-points">
            <li><Check size={16} aria-hidden="true" />Keine App für deine Kunden</li>
            <li><Check size={16} aria-hidden="true" />Jedes Smartphone wird zum Scanner</li>
            <li><Check size={16} aria-hidden="true" />Startklar mit Vorlage für deine Branche</li>
          </ul>
        </div>
        <HeroStage allowMotion={allowMotion} />
      </div>
    </section>
  );
}

function Facts() {
  const items = ['Barbershop', 'Café', 'Beauty', 'Fitness', 'Restaurant', 'Einzelhandel'];
  return (
    <div className="ld-facts" aria-label="Für welche Geschäfte">
      <div className="ld-wrap ld-facts-inner">
        <p>Für jedes Geschäft mit Stammkunden</p>
        <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
      </div>
    </div>
  );
}

function Steps() {
  return (
    <section className="ld-section ld-light ld-steps" id="ablauf" aria-labelledby="steps-title">
      <div className="ld-wrap">
        <div className="ld-head" data-reveal>
          <span className="ld-eyebrow">So geht’s</span>
          <h2 id="steps-title">In drei Schritten zu mehr Stammkunden.</h2>
          <p>Kein neues Kassensystem, keine Technik im Laden. Ein Aufsteller an der Kasse und das Handy, das ohnehin dort liegt.</p>
        </div>
        <ol className="ld-step-list">
          <li data-reveal>
            <div className="ld-step-visual">
              <div className="ld-poster">
                <span>Kaffeebar Ost</span>
                <strong>Hol dir deine Karte.</strong>
                <QrImage value={location.origin + '/s/beispiel'} label="Beispiel-QR-Code" />
              </div>
            </div>
            <span className="ld-step-num">1</span>
            <h3>Aufsteller hinstellen</h3>
            <p>Deine Kunden scannen den QR-Code an der Kasse und haben in einer Minute ihre Karte im Handy. Den Aufsteller druckst du direkt aus Rangvio aus.</p>
          </li>
          <li data-reveal style={{ '--d': '100ms' }}>
            <div className="ld-step-visual">
              <LoyaltyCard shop="Kaffeebar Ost" rank="Bronze" material="bronze" tier={1} holder="Mika Weber" meta="4 / 6" interactive={false}>
                <Stamp note="Punkte">+1</Stamp>
              </LoyaltyCard>
            </div>
            <span className="ld-step-num">2</span>
            <h3>Beim Bezahlen scannen</h3>
            <p>Dein Team scannt die Karte mit dem Handy und tippt die Leistung an. Die Punkte erscheinen sofort beim Kunden.</p>
          </li>
          <li data-reveal style={{ '--d': '200ms' }}>
            <div className="ld-step-visual">
              <LoyaltyCard shop="Kaffeebar Ost" rank="Gold" material="gold" tier={3} holder="Mika Weber" meta={materialNames.gold} interactive={false} />
            </div>
            <span className="ld-step-num">3</span>
            <h3>Kunden steigen auf</h3>
            <p>Mit jedem Rang bekommt die Karte ein edleres Material und dein Kunde bessere Rabatte. Das ist ein Grund, wiederzukommen.</p>
          </li>
        </ol>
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
            <span className="ld-eyebrow">Live-Demo</span>
            <h2 id="demo-title">Probier einen Besuch aus.</h2>
          </div>
          <div className="ld-chips" role="radiogroup" aria-label="Beispiel für Branche">
            {industries.map((item) => (
              <button key={item.id} type="button" role="radio" aria-checked={item.id === industry.id} onClick={() => setIndustry(item)}>{item.label}</button>
            ))}
          </div>
        </div>
        <div data-reveal><LandingDemo industry={industry} /></div>
        <div className="ld-inline-cta" data-reveal>
          <p>Gefällt dir das? Wir richten es für deinen Laden ein.</p>
          <a className="button primary" href="#kontakt">Pilotgespräch anfragen <ArrowRight size={16} aria-hidden="true" /></a>
        </div>
      </div>
    </section>
  );
}

function Insights() {
  return (
    <section className="ld-section ld-light" id="auswertung" aria-labelledby="insights-title">
      <div className="ld-wrap ld-split">
        <div className="ld-head" data-reveal>
          <span className="ld-eyebrow">Auswertung</span>
          <h2 id="insights-title">Sieh, wer wiederkommt.</h2>
          <p>Wie viele Kunden ein zweites Mal kommen, in welchem Rhythmus, zu welcher Uhrzeit. Wer kurz vor dem nächsten Rang steht und wer lange nicht da war. Rangvio fasst das in klaren Sätzen zusammen.</p>
          <ul className="ld-checks">
            <li><Check size={17} aria-hidden="true" />Zeitraum 7, 30 oder 90 Tage, mit Vergleich zum Vorzeitraum</li>
            <li><Check size={17} aria-hidden="true" />Heatmap nach Wochentag und Uhrzeit</li>
            <li><Check size={17} aria-hidden="true" />Beliebteste Leistungen und Stempel je Teammitglied</li>
          </ul>
        </div>
        <div data-reveal style={{ '--d': '120ms' }}><Cockpit /></div>
      </div>
    </section>
  );
}

function Moments({ allowMotion }) {
  return (
    <section className="ld-section ld-moments" id="naehe" aria-labelledby="near-title">
      <div className="ld-wrap">
        <div className="ld-head" data-reveal>
          <span className="ld-eyebrow">Nähe-Momente</span>
          <h2 id="near-title">Erinnere Kunden, wenn sie <em className="serif">vorbeigehen</em>.</h2>
          <p>Liegt die Karte in Apple Wallet, erscheint auf dem Sperrbildschirm ein Hinweis, sobald dein Kunde in der Nähe ist. Mit seinem Namen, seinem Rang und den Punkten, die ihm noch fehlen. Probier es aus.</p>
        </div>
        <div data-reveal><Nearby allowMotion={allowMotion} /></div>
        <p className="ld-fineprint" data-reveal>Ein stiller Hinweis auf dem Sperrbildschirm, keine Werbenachricht mit Ton. Das iPhone prüft die Nähe selbst; Rangvio verfolgt keine Standorte. Wann genau der Hinweis erscheint, entscheidet Apple. In Google Wallet liegt die Karte ebenfalls, dort ohne eigenen Nähe-Text. In allen Paketen enthalten.</p>
      </div>
    </section>
  );
}

function BrandSection() {
  return (
    <section className="ld-section ld-light ld-brand-section" id="marke" aria-labelledby="brand-title">
      <div className="ld-wrap ld-split ld-split-reverse">
        <div className="ld-head" data-reveal>
          <span className="ld-eyebrow">Premium · Dein Kartendesign</span>
          <h2 id="brand-title">Deine Marke auf jeder Karte.</h2>
          <p>Lade dein Logo hoch, der Hintergrund wird automatisch entfernt. Es erscheint als Folie, die beim Neigen glänzt, als Prägung, als Muster oder im Original. In jedem Rang-Material und als Logo in Apple Wallet.</p>
          <p>Dazu eigene Rangnamen, eigene Leistungen, Punkte und Rabatte.</p>
        </div>
        <div data-reveal style={{ '--d': '120ms' }}><BrandShowcase /></div>
      </div>
    </section>
  );
}

function Wallet() {
  return (
    <section className="ld-section ld-wallet-section" aria-labelledby="wallet-title">
      <div className="ld-wrap ld-split">
        <div className="ld-head" data-reveal>
          <span className="ld-eyebrow">Für deine Kunden</span>
          <h2 id="wallet-title">Alle Lieblingsläden in einer Mappe.</h2>
          <p>Deine Kunden sammeln die Karten mehrerer Läden in einer Kartenmappe auf ihrem Handy, ohne Konto und ohne Passwort. Deine Karte ist immer griffbereit, statt in einer Schublade mit Papierkarten zu verschwinden.</p>
          <ul className="ld-checks">
            <li><Smartphone size={17} aria-hidden="true" />Öffnet sich im Browser, keine App nötig</li>
            <li><WalletCards size={17} aria-hidden="true" />Passt in Apple Wallet und Google Wallet</li>
            <li><Layers size={17} aria-hidden="true" />Jeder Laden behält seine eigene Karte und seine Regeln</li>
          </ul>
        </div>
        <div data-reveal style={{ '--d': '120ms' }}><CardStack /></div>
      </div>
    </section>
  );
}

const planRows = [
  ['Digitale Karte mit Rängen, im Browser und in Apple und Google Wallet', true, true],
  ['Scanner und Buchung per Handy für dein Team', true, true],
  ['Branchenvorlage mit vier Rängen und Rabattstaffel', true, true],
  ['Auswertung mit Rückkehrquote, Heatmap und Chancenlisten', true, true],
  ['Nähe-Momente in Apple Wallet', true, true],
  ['QR-Aufsteller und Ersatzkarte bei Verlust', true, true],
  ['Eigene Leistungen, Punkte, Ränge, Rabatte und Fristen', false, true],
  ['Eigenes Logo als Kartendesign', false, true],
];

function Plans() {
  return (
    <section className="ld-section ld-light ld-plans" id="pakete" aria-labelledby="plans-title">
      <div className="ld-wrap">
        <div className="ld-head" data-reveal>
          <span className="ld-eyebrow">Pakete</span>
          <h2 id="plans-title">Zwei Pakete. Alles Wichtige ist dabei.</h2>
          <p>Starte mit der bewährten Vorlage oder gestalte dein Programm selbst. Du kannst jederzeit wechseln, deine Kunden behalten Rang und Punkte.</p>
        </div>
        <div className="ld-plan-table" data-reveal>
          <div className="ld-plan-cols" aria-hidden="true">
            <span />
            <div><h3>Standard</h3><p>Das komplette Treueprogramm mit Vorlage für deine Branche.</p></div>
            <div className="hot"><span className="ld-plan-badge">Empfohlen</span><h3>Premium</h3><p>Alles aus Standard, dazu dein eigenes Programm und Design.</p></div>
          </div>
          <table>
            <caption className="sr-only">Vergleich der Pakete Standard und Premium</caption>
            <thead className="sr-only"><tr><th scope="col">Funktion</th><th scope="col">Standard</th><th scope="col">Premium</th></tr></thead>
            <tbody>
              {planRows.map(([label, standard, premium]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  {[standard, premium].map((included, index) => (
                    <td key={index} className={index ? 'hot' : undefined}>
                      {included ? <Check size={18} aria-label="enthalten" /> : <Minus size={18} aria-label="nicht enthalten" />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="ld-plan-foot">
            <p><strong>Pilotphase:</strong> Den Preis besprechen wir persönlich mit dir. Wir begleiten deinen Start persönlich.</p>
            <a className="button primary" href="#kontakt">Pilotplatz anfragen <ArrowRight size={16} aria-hidden="true" /></a>
          </div>
        </div>
      </div>
    </section>
  );
}

const trust = [
  [UserRound, 'Wenig Daten', 'Name und Straße, mehr nicht. Die Straße dient nur dem Abgleich vor Ort, wenn eine verlorene Karte ersetzt wird.'],
  [MapPinOff, 'Kein Standort-Tracking', 'Für Nähe-Momente prüft das iPhone selbst, ob der Laden in der Nähe ist. Bei uns kommt kein Standort an.'],
  [LockKeyhole, 'Keine Werbung, kein Weiterverkauf', 'Die Daten deiner Kunden gehören zu deinem Laden. Andere Läden sehen sie nicht.'],
  [KeyRound, 'Private Kartenlinks', 'Jede Karte hat einen eigenen, geheimen Link. Nach einem Kartentausch wird der alte Link sofort ungültig.'],
];

const questions = [
  { title: 'Brauche ich ein neues Kassensystem?', text: 'Nein. Dein Team bucht Punkte mit dem Handy in Rangvio. Bezahlt wird wie gewohnt an deiner Kasse.' },
  { title: 'Müssen meine Kunden eine App installieren?', text: 'Nein. Die Karte öffnet sich direkt im Browser und lässt sich in Apple Wallet oder Google Wallet legen. Darum musst du dich nicht kümmern, die Wallet-Anbindung läuft über Rangvio.' },
  { title: 'Wie viel Zeit kostet das mein Team?', text: 'Ein Scan und ein Tippen pro Besuch, wenige Sekunden. Die Kasse sieht dabei sofort, welcher Rabatt für diesen Kunden gilt.' },
  { title: 'Was kostet Rangvio?', text: 'In der Pilotphase besprechen wir den Preis persönlich und passend zu deinem Laden. Frag einfach ein Gespräch an.' },
  { title: 'Was ist mit Kunden ohne Smartphone?', text: 'Die Karte braucht ein Smartphone mit Browser. Kunden ohne Smartphone bedienst du wie bisher, an deiner Kasse ändert sich nichts.' },
  { title: 'Wie funktionieren die Nähe-Momente?', text: 'Liegt die Karte in Apple Wallet, zeigt das iPhone einen Hinweis auf dem Sperrbildschirm, wenn dein Kunde in der Nähe ist. Den Umkreis (100 bis 1.000 m), die Texte und Zeitfenster legst du fest. Das iPhone prüft die Nähe selbst, Rangvio sieht keinen Standort.' },
  { title: 'Passt Rangvio zu meiner Branche?', text: 'Wenn deine Kunden wiederkommen sollen: ja. Barbershops, Cafés, Studios, Restaurants, Beauty und Einzelhandel. Du startest mit einer Vorlage für deine Branche.' },
  { title: 'Was passiert, wenn ein Kunde seine Karte verliert?', text: 'Dein Team stellt nach einem kurzen Abgleich vor Ort eine Ersatzkarte aus. Rang und Punkte bleiben, die alte Karte wird gesperrt.' },
  { title: 'Kann ich das Paket wechseln?', text: 'Ja. Wechselst du von Premium zu Standard, bleiben deine Regeln bestehen. Deine Kunden behalten in jedem Fall Rang und Punkte.' },
];

function Trust() {
  return (
    <section className="ld-section ld-light ld-trust" id="fragen" aria-labelledby="trust-title">
      <div className="ld-wrap">
        <div className="ld-head" data-reveal>
          <span className="ld-eyebrow">Datenschutz</span>
          <h2 id="trust-title">Vertrauen ist Teil des Programms.</h2>
        </div>
        <div className="ld-trust-grid">
          {trust.map(([Icon, title, text], index) => (
            <article key={title} data-reveal style={{ '--d': index * 60 + 'ms' }}>
              <Icon size={22} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <div className="ld-faq-grid">
          <div className="ld-head" data-reveal>
            <span className="ld-eyebrow">Fragen</span>
            <h2 id="faq-title">Gut zu wissen.</h2>
            <p>Noch etwas offen? Frag uns im Pilotgespräch.</p>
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
      </div>
    </section>
  );
}

function Contact({ site }) {
  const [sent, setSent] = useState(null);
  const email = publicEmail(site.pilotContactEmail);
  function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const body = [
      `Name: ${data.name}`, `Geschäft: ${data.business}`, `Branche: ${data.industry}`, `Telefon oder WhatsApp: ${data.phone}`,
      data.note ? `\n${data.note}` : '',
    ].join('\n');
    if (email) {
      window.location.href = `mailto:${email}?subject=${encodeURIComponent('Pilotgespräch Rangvio: ' + data.business)}&body=${encodeURIComponent(body)}`;
      setSent('mail');
    } else if (site.pilotContactUrl) {
      window.open(site.pilotContactUrl, '_blank', 'noopener');
      setSent('link');
    }
  }
  return (
    <section className="ld-contact" id="kontakt" aria-labelledby="contact-title">
      <div className="ld-wrap ld-contact-grid">
        <div className="ld-contact-copy" data-reveal>
          <span className="ld-eyebrow">Pilotgespräch</span>
          <h2 id="contact-title">Mach aus Besuchen <em className="serif">Gewohnheiten</em>.</h2>
          <p>Wir zeigen dir Rangvio persönlich und starten deinen Piloten gemeinsam mit dir.</p>
          <ul className="ld-checks">
            <li><Check size={17} aria-hidden="true" />Persönliches Gespräch, kein Verkaufsdruck</li>
            <li><Check size={17} aria-hidden="true" />Startklar mit Vorlage für deine Branche</li>
            <li><Check size={17} aria-hidden="true" />Deine Kundendaten bleiben bei deinem Laden</li>
          </ul>
          <a className="ld-text-link" href={shopLoginHref}>Lieber erst selbst klicken? {loginLabel === 'Login' ? 'Zum Login' : 'Inhaber-Demo öffnen'} <ArrowRight size={15} aria-hidden="true" /></a>
        </div>
        {!email && !site.pilotContactUrl ? (
          <div className="ld-form ld-form-soon" data-reveal style={{ '--d': '120ms' }}>
            <h3>Pilotplätze werden gerade vergeben.</h3>
            <p>Die Online-Anfrage ist in Kürze hier freigeschaltet. Bis dahin kannst du Rangvio mit Beispieldaten selbst ausprobieren, als Team am Tresen und als Inhaber.</p>
            <a className="button primary large" href={shopLoginHref}>{loginLabel === 'Login' ? 'Zum Login' : 'Inhaber-Demo öffnen'} <ArrowRight size={18} aria-hidden="true" /></a>
            <a className="button outline large" href="#demo">Zur Live-Demo</a>
          </div>
        ) : (
        <form className="ld-form" onSubmit={submit} data-reveal style={{ '--d': '120ms' }}>
          <label><span>Dein Name</span><input name="name" required autoComplete="name" /></label>
          <label><span>Name deines Geschäfts</span><input name="business" required autoComplete="organization" /></label>
          <label><span>Branche</span>
            <select name="industry" defaultValue="Barbershop">
              {industries.map((item) => <option key={item.id}>{item.label === 'Laden' ? 'Einzelhandel' : item.label}</option>)}
              <option>Andere</option>
            </select>
          </label>
          <label><span>Telefon oder WhatsApp</span><input name="phone" required type="tel" autoComplete="tel" /></label>
          <label className="wide"><span>Was ist dir wichtig? <small>(optional)</small></span><textarea name="note" rows="3" /></label>
          <button className="button primary large wide" type="submit">Pilotgespräch anfragen <ArrowRight size={18} aria-hidden="true" /></button>
          <p className="wide ld-form-note" role="status">
            {sent === 'mail' && 'Dein E-Mail-Programm öffnet sich mit deiner Anfrage. Du musst sie nur noch absenden.'}
            {sent === 'link' && 'Die Terminbuchung hat sich in einem neuen Tab geöffnet.'}
            {!sent && 'Wir nutzen deine Angaben nur, um uns bei dir zu melden.'}
          </p>
        </form>
        )}
      </div>
    </section>
  );
}

export function Landing() {
  const allowMotion = useMotionAllowed();
  const sticky = useStickyCta();
  const [industry, setIndustry] = useState(industries[0]);
  const [site, setSite] = useState(() => staticPreview ? {
    pilotContactUrl: publicHttpsUrl(import.meta.env.VITE_PREVIEW_CONTACT_URL)?.href,
    pilotContactEmail: publicEmail(import.meta.env.VITE_PREVIEW_CONTACT_EMAIL),
    imprintUrl: publicHttpsUrl(import.meta.env.VITE_PREVIEW_IMPRINT_URL)?.href,
    privacyUrl: publicHttpsUrl(import.meta.env.VITE_PREVIEW_PRIVACY_URL)?.href,
  } : {});
  useReveal();
  useEffect(() => {
    if (staticPreview) return;
    const controller = new AbortController();
    api('/site', { signal: controller.signal }).then(setSite).catch(() => {});
    return () => controller.abort();
  }, []);

  return (
    <div className="ld-page">
      <SalesHeader />
      <main id="main">
        <Hero allowMotion={allowMotion} />
        <Facts />
        <Steps />
        <Demo industry={industry} setIndustry={setIndustry} />
        <Insights />
        <Moments allowMotion={allowMotion} />
        <BrandSection />
        <Wallet />
        <Plans />
        <Trust />
        <Contact site={site} />
      </main>
      <footer className="ld-footer">
        <div className="ld-wrap ld-footer-inner">
          <div className="footer-identity"><Brand /><ProductCredit design /></div>
          <nav aria-label="Weitere Links">
            {site.imprintUrl && <a href={site.imprintUrl} rel="noreferrer">Impressum</a>}
            {site.privacyUrl && <a href={site.privacyUrl} rel="noreferrer">Datenschutz</a>}
            <a href="#kontakt">Kontakt</a>
            <a href={shopLoginHref}>{loginLabel}</a>
          </nav>
        </div>
      </footer>
      <div className="ld-sticky" data-visible={sticky || undefined} aria-hidden={!sticky}>
        <a className="button primary large" href="#kontakt" tabIndex={sticky ? 0 : -1}>Kostenloses Pilotgespräch <ArrowRight size={18} aria-hidden="true" /></a>
      </div>
    </div>
  );
}
