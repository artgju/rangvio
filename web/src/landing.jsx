import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, BadgePercent, ChevronDown, Layers3, Pause, Play, QrCode, ScanLine, Scissors, Settings2, TrendingUp } from 'lucide-react';
import { api } from './api.js';
import { Brand, ProductCredit } from './ui.jsx';
import { LandingDemo } from './landing-demo.jsx';
import silverTicket from './assets/studio-nord-silber.webp';
import goldTicket from './assets/studio-nord-gold.webp';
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
const assetBase = import.meta.env.BASE_URL + 'assets/';

const flow = [
  { Icon: QrCode, title: 'Karte holen', text: 'Dein Kunde scannt den Shop-Code und erstellt seine persönliche Treuekarte.', detail: 'Kundenkarte', value: 'Studio Nord', sub: 'Mika Weber' },
  { Icon: ScanLine, title: 'Besuch buchen', text: 'Dein Team scannt die Karte und bucht den Haarschnitt. Mika bekommt vier Punkte.', detail: 'Haarschnitt gebucht', value: '+4 Punkte', sub: 'Silber · vorher 6 von 10' },
  { Icon: TrendingUp, title: 'Gold erreichen', text: 'Mit zehn Punkten steigt Mika auf. Sein neuer Rang bringt ihm zehn Prozent auf Haarschnitte.', detail: 'Rangaufstieg', value: 'Gold', sub: '10 % auf Haarschnitte' },
];

function motionAllowed() {
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData;
}

function useMotionAllowed() {
  const [allowed, setAllowed] = useState(motionAllowed);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setAllowed(motionAllowed());
    query.addEventListener('change', update);
    navigator.connection?.addEventListener?.('change', update);
    return () => {
      query.removeEventListener('change', update);
      navigator.connection?.removeEventListener?.('change', update);
    };
  }, []);
  return allowed;
}

function useInView(ref, threshold) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let intersects = !('IntersectionObserver' in window);
    const update = () => setVisible(intersects && !document.hidden);
    const observer = 'IntersectionObserver' in window && new IntersectionObserver(([entry]) => {
      intersects = entry.isIntersecting && entry.intersectionRatio >= threshold;
      update();
    }, { threshold: [0, threshold] });
    if (observer) observer.observe(element);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      if (observer) observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [ref, threshold]);
  return visible;
}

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
        <a href={shopLoginHref} className="sales-login">Shop-Login <ArrowUpRight size={17} aria-hidden="true" /></a>
      </div>
    </header>
  );
}

function HeroVisual({ allowMotion }) {
  const stage = useRef(null);
  const film = useRef(null);
  const visible = useInView(stage, .04);
  const [paused, setPaused] = useState(false);
  const [requested, setRequested] = useState(false);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const moving = allowMotion && visible && !paused && !failed;
  useEffect(() => {
    if (!allowMotion) setStarted(false);
    if (moving) setRequested(true);
    if (!film.current) return;
    if (moving) film.current.play().catch(error => {
      if (error.name === 'NotAllowedError') setPaused(true);
    });
    else film.current.pause();
  }, [moving, requested, allowMotion]);
  useEffect(() => {
    if (!moving) return;
    const node = stage.current;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    let frame = 0, pointerX = 0, pointerY = 0;
    const paint = () => {
      frame = 0;
      const bounds = node.getBoundingClientRect();
      const scroll = Math.max(-1, Math.min(1, (window.innerHeight * .42 - bounds.top - bounds.height * .44) / window.innerHeight));
      node.style.setProperty('--hero-x', (pointerX * 8).toFixed(2) + 'px');
      node.style.setProperty('--hero-y', (scroll * 13 + pointerY * 4).toFixed(2) + 'px');
      node.style.setProperty('--light-x', (pointerX * 22).toFixed(2) + 'px');
      node.style.setProperty('--light-y', (pointerY * 12).toFixed(2) + 'px');
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };
    const pointer = event => {
      const rect = node.getBoundingClientRect();
      pointerX = (event.clientX - rect.left) / rect.width * 2 - 1;
      pointerY = (event.clientY - rect.top) / rect.height * 2 - 1;
      schedule();
    };
    const reset = () => { pointerX = 0; pointerY = 0; schedule(); };
    if (fine) {
      node.addEventListener('pointermove', pointer, {passive: true});
      node.addEventListener('pointerleave', reset);
    }
    window.addEventListener('scroll', schedule, {passive: true});
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      node.removeEventListener('pointermove', pointer);
      node.removeEventListener('pointerleave', reset);
      ['--hero-x', '--hero-y', '--light-x', '--light-y'].forEach(name => node.style.removeProperty(name));
    };
  }, [moving]);
  return (
    <figure className="sales-hero-visual" ref={stage}>
      <div className="sales-hero-lens">
        <img src={assetBase + 'rangvio-hero-still.webp'} width="960" height="720" fetchPriority="high"
          alt="Rangvio für den Barbershop mit Kundenkarte und Präzisionstrimmer."
          onError={event => {
            const photo = event.currentTarget;
            if (!photo.src.endsWith('/rangvio-editorial.webp')) {
              photo.src = assetBase + 'rangvio-editorial.webp';
              photo.alt = 'Ein Barber schneidet seinem Kunden einen Fade.';
            }
          }} />
        {allowMotion && requested && !failed && <video ref={film} src={assetBase + 'rangvio-hero-motion.mp4'} aria-hidden="true"
          className={started ? 'has-frame' : ''} muted loop playsInline preload="none" disablePictureInPicture
          onPlaying={() => setStarted(true)} onError={() => setFailed(true)} />}
      </div>
      <i className="sales-lens-light" aria-hidden="true" />
      {allowMotion && !failed && <button className="sales-motion-control" type="button" onClick={() => setPaused(!paused)}
        aria-label={paused ? 'Produktanimation abspielen' : 'Produktanimation pausieren'} title={paused ? 'Produktanimation abspielen' : 'Produktanimation pausieren'}>
        {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
      </button>}
    </figure>
  );
}

function SalesHero({ allowMotion }) {
  return (
    <section className="sales-hero" aria-labelledby="sales-title">
      <div className="sales-hero-copy">
        <p className="sales-kicker"><span aria-hidden="true" /> Digitale Treuekarte für Barbershops</p>
        <h1 id="sales-title">Guter Cut.<br /><em>Treue Kunden.</em></h1>
        <p className="sales-intro">Nach dem Cut scannt dein Team die Karte. Deine Kunden sammeln Punkte, steigen im Rang auf und sehen ihre Rabatte direkt im Wallet.</p>
        <div className="sales-actions">
          <a className="sales-button sales-primary" href="#demo">Demo ausprobieren <ArrowUpRight size={20} aria-hidden="true" /></a>
          <a className="sales-button sales-secondary" href="#ablauf">Ablauf ansehen <ArrowDown size={17} aria-hidden="true" /></a>
        </div>
      </div>
      <HeroVisual allowMotion={allowMotion} />
    </section>
  );
}

function SalesFlow({ allowMotion }) {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const scene = useRef(null);
  const inView = useInView(scene, .34);
  const running = allowMotion && inView && playing;
  const slide = flow[active];
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => {
      if (active < flow.length - 1) setActive(active + 1);
      else setPlaying(false);
    }, 4700);
    return () => window.clearTimeout(timer);
  }, [running, active]);
  const select = index => { setPlaying(false); setActive(index); };
  function toggle() {
    if (!playing && active === flow.length - 1) setActive(0);
    setPlaying(!playing);
  }
  return (
    <section className="sales-flow" id="ablauf" aria-labelledby="sales-flow-title">
      <div className="sales-wrap sales-flow-layout">
        <div className="sales-flow-copy">
          <h2 id="sales-flow-title">Vom ersten Scan <span>zum Stammkunden.</span></h2>
          <ol className="sales-flow-list" aria-label="Schritte des Treueprogramms">
            {flow.map(({ Icon, title, text }, index) => (
              <li key={title}>
                <button type="button" aria-pressed={active === index} aria-controls="sales-flow-scene"
                  onFocus={() => setPlaying(false)} onClick={() => select(index)}>
                  <Icon size={21} strokeWidth={1.7} aria-hidden="true" />
                  <span><strong>{title}</strong><span>{text}</span></span>
                  <ArrowUpRight size={17} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ol>
        </div>
        <figure ref={scene} id="sales-flow-scene" className={'sales-flow-scene sales-scene-' + active}
          data-moving={allowMotion && inView || undefined}>
          <img className="sales-shop-photo" src={assetBase + 'rangvio-shop-urban.webp'} width="1728" height="1152" loading="lazy"
            alt="Barber und Kunde zeigen die digitale Karte am Tresen." />
          <div className="sales-story-pass" aria-hidden="true">
            <img src={silverTicket} alt="" width="660" height="698" loading="lazy" />
            <img className="sales-story-gold" src={goldTicket} alt="" width="660" height="698" loading="lazy" />
            <i className="sales-read-line" />
          </div>
          <figcaption className="sales-story-caption" aria-live={running ? 'off' : 'polite'} aria-atomic="true">
            <span>{slide.detail}</span><strong key={slide.value}>{slide.value}</strong><small>{slide.sub}</small>
          </figcaption>
          {allowMotion && <button type="button" className="sales-motion-control sales-tour-control"
            aria-label={playing ? 'Automatischen Ablauf pausieren' : 'Automatischen Ablauf abspielen'}
            title={playing ? 'Automatischen Ablauf pausieren' : 'Automatischen Ablauf abspielen'} onClick={toggle}>
            {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
          </button>}
        </figure>
      </div>
    </section>
  );
}

function Program() {
  return (
    <section className="sales-program" id="programm" aria-labelledby="sales-program-title">
      <div className="sales-wrap sales-program-grid">
        <div className="sales-program-copy">
          <p className="sales-kicker"><Settings2 size={15} aria-hidden="true" /> Für Shopinhaber</p>
          <h2 id="sales-program-title">Dein Laden.<br />Deine Regeln.</h2>
          <p>Starte mit festen Regeln aus der Standardvorlage. Mit Premium bestimmst du, welche Leistungen Punkte bringen und welche Vorteile jeder Rang bietet.</p>
          <ul>
            <li><Scissors size={19} aria-hidden="true" /><span>Punkte pro Leistung, vom Barttrimmen bis zum Komplettservice</span></li>
            <li><Layers3 size={19} aria-hidden="true" /><span>Eigene Ränge, Aufstiege und Verfallsfristen</span></li>
            <li><BadgePercent size={19} aria-hidden="true" /><span>Rabatte je Rang und Leistung</span></li>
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
            <div><small>Beispielprogramm</small><h3>Studio Nord</h3></div>
            <Scissors size={33} strokeWidth={1.55} aria-hidden="true" />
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
      <h2 id="sales-faq-title">Gut zu wissen.</h2>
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
  const allowMotion = useMotionAllowed();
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
    <div className="sales-page" style={{ '--sales-pass-art': `url("${import.meta.env.BASE_URL}assets/rangvio-pass.webp")` }}>
      <SalesHeader />
      <main id="main">
        <SalesHero allowMotion={allowMotion} />
        <SalesFlow allowMotion={allowMotion} />
        <LandingDemo allowMotion={allowMotion} />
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
