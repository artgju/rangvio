import React, { useEffect, useState } from 'react';
import { BellRing, Clock3, MapPin, Repeat2, TrendingUp, Users, WalletCards } from 'lucide-react';
import { LoyaltyCard, materialFor, materialNames } from './card.jsx';
import { ladder } from './landing-demo.jsx';

/* ───────── Sperrbildschirm (Hero und Nähe-Momente) ───────── */

export function LockScreen({ note, card, small = false }) {
  return (
    <div className={'ld-lock' + (small ? ' ld-lock-small' : '')}>
      <div className="ld-lock-screen">
        <div className="ld-lock-island" aria-hidden="true" />
        <p className="ld-lock-date">Dienstag, 14. Januar</p>
        <p className="ld-lock-time">9:41</p>
        {note && (
          <div className="ld-note" key={note.key}>
            <span className="ld-note-icon" aria-hidden="true"><WalletCards size={16} /></span>
            <div>
              <p className="ld-note-head"><strong>{note.shop}</strong><span>jetzt</span></p>
              <p className="ld-note-text">{note.text}</p>
            </div>
          </div>
        )}
        {card && <div className="ld-lock-card">{card}</div>}
      </div>
    </div>
  );
}

const heroScenes = [
  { shop: 'Studio Nord', rank: 2, text: 'Mika, nur noch 2 Punkte bis Gold. Du bist gerade um die Ecke.' },
  { shop: 'Kaffeebar Ost', rank: 1, text: 'Lange nicht gesehen, Mika. Deine Bronze-Karte wartet auf dich.' },
  { shop: 'Atelier Rosa', rank: 3, text: 'Als Gold-Mitglied bekommst du 15 % auf dein Facial.' },
  { shop: 'Buchladen Mitte', rank: 0, text: 'Willkommen, Mika. Noch 3 Punkte bis Bronze.' },
];

export function HeroStage({ allowMotion }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!allowMotion) return;
    const timer = setInterval(() => setIndex((current) => (current + 1) % heroScenes.length), 4200);
    return () => clearInterval(timer);
  }, [allowMotion]);
  const scene = heroScenes[index];
  const step = ladder[scene.rank];
  const material = materialFor(scene.rank, ladder.length, step.name);
  return (
    <div className="ld-hero-stage" role="img" aria-label={`Sperrbildschirm mit Hinweis von ${scene.shop}: ${scene.text}`}>
      <LockScreen
        note={{ key: index, shop: scene.shop, text: scene.text }}
        card={<LoyaltyCard shop={scene.shop} rank={step.name} material={material} tier={scene.rank} holder="Mika Weber" meta={materialNames[material]} interactive={false} />}
      />
      <div className="ld-hero-tile" aria-hidden="true">
        <span>Rückkehrquote</span>
        <strong>64 %</strong>
        <small><TrendingUp size={13} /> +6 Punkte ggü. Vormonat</small>
        <em>Beispielwerte</em>
      </div>
    </div>
  );
}

/* ───────── Auswertung ───────── */

const periods = {
  7: { visits: 84, visitsDelta: 8, returning: 58, rhythm: 19, upgrades: 4, insight: 'Samstag zwischen 11 und 14 Uhr ist deine stärkste Zeit. Dienstagvormittag bleibt ruhig.' },
  30: { visits: 312, visitsDelta: 12, returning: 64, rhythm: 24, upgrades: 18, insight: '9 Stammkunden waren seit über 40 Tagen nicht da. 6 davon sind Silber oder Gold.' },
  90: { visits: 921, visitsDelta: 19, returning: 67, rhythm: 26, upgrades: 47, insight: 'Von Bronze zu Silber steigen 41 % auf. Haarschnitt ist die Leistung, die am häufigsten Punkte bringt.' },
};
const days = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const hours = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];

function heat(day, hour, period) {
  const base = day === 5 ? 0.75 : day === 4 ? 0.55 : day === 1 ? 0.18 : 0.35;
  const peak = Math.exp(-((hour - (day === 5 ? 12 : 17)) ** 2) / 8);
  const wobble = ((day * 7 + hour * 3 + period) % 5) / 25;
  return Math.min(1, base * 0.6 + peak * 0.55 + wobble);
}

export function Cockpit() {
  const [period, setPeriod] = useState(30);
  const data = periods[period];
  const format = new Intl.NumberFormat('de-DE');
  return (
    <div className="ld-cockpit" aria-label="Beispiel der Auswertung für Inhaber">
      <div className="ld-cockpit-bar">
        <p><strong>Auswertung</strong> · Studio Nord</p>
        <div className="ld-seg" role="radiogroup" aria-label="Zeitraum">
          {[7, 30, 90].map((value) => (
            <button key={value} type="button" role="radio" aria-checked={period === value} onClick={() => setPeriod(value)}>{value} Tage</button>
          ))}
        </div>
      </div>
      <div className="ld-kpis">
        <div><span><Users size={15} aria-hidden="true" /> Besuche</span><strong>{format.format(data.visits)}</strong><small className="up">+{data.visitsDelta} % ggü. Vorzeitraum</small></div>
        <div><span><Repeat2 size={15} aria-hidden="true" /> Rückkehrquote</span><strong>{data.returning} %</strong><small>kommen ein zweites Mal</small></div>
        <div><span><Clock3 size={15} aria-hidden="true" /> Besuchsrhythmus</span><strong>{data.rhythm} Tage</strong><small>im Schnitt zwischen Besuchen</small></div>
        <div><span><TrendingUp size={15} aria-hidden="true" /> Aufstiege</span><strong>{data.upgrades}</strong><small>in einen höheren Rang</small></div>
      </div>
      <div className="ld-cockpit-grid">
        <div className="ld-panel">
          <p className="ld-panel-title">Wann deine Kunden kommen</p>
          <div className="ld-heat" role="img" aria-label="Heatmap der Besuche nach Wochentag und Uhrzeit">
            <span />
            {hours.map((hour) => <span key={hour} className="ld-heat-h">{hour % 2 ? '' : hour}</span>)}
            {days.map((day, d) => (
              <React.Fragment key={day}>
                <span className="ld-heat-d">{day}</span>
                {hours.map((hour) => <i key={hour} style={{ '--v': heat(d, hour, period).toFixed(2) }} />)}
              </React.Fragment>
            ))}
          </div>
        </div>
        <div className="ld-panel">
          <p className="ld-panel-title">Kurz vor dem Aufstieg</p>
          <ul className="ld-people">
            <li><span>Mika W.</span><em>noch 2 Punkte bis Gold</em></li>
            <li><span>Jonas K.</span><em>noch 1 Punkt bis Silber</em></li>
            <li><span>Lea S.</span><em>noch 3 Punkte bis Bronze</em></li>
          </ul>
          <p className="ld-panel-title">Lange nicht da</p>
          <ul className="ld-people">
            <li><span>Ali R.</span><em>seit 41 Tagen, Silber</em></li>
            <li><span>Nina B.</span><em>seit 38 Tagen, Gold</em></li>
          </ul>
        </div>
      </div>
      <p className="ld-insight"><strong>Erkenntnis:</strong> {data.insight}</p>
      <p className="ld-sample">Beispieldaten. Rangvio zeigt Besuche und Treue, keine Umsätze.</p>
    </div>
  );
}

/* ───────── Nähe-Momente ───────── */

const situations = [
  { id: 'near', rank: 2, meta: '6 / 8', label: 'Kurz vor Aufstieg', text: 'Mika, nur noch 2 Punkte bis Gold. Du bist gerade um die Ecke.' },
  { id: 'away', rank: 2, meta: '3 / 8', label: 'Lange nicht da', text: 'Lange nicht gesehen, Mika. Dein Platz im Rang Silber wartet.' },
  { id: 'new', rank: 0, meta: '1 / 5', label: 'Neu dabei', text: 'Willkommen bei Studio Nord, Mika. Beim nächsten Besuch geht es Richtung Bronze.' },
  { id: 'top', rank: 3, meta: 'Gold', label: 'Höchster Rang', text: 'Schön, dass du da bist, Mika. Als Gold-Mitglied gibt es 15 % auf deinen Haarschnitt.' },
  { id: 'window', rank: 2, meta: '4 / 8', label: 'Zeitfenster Di 10–12', text: 'Dienstagvormittag ist bei uns ruhig, Mika. Komm ohne Wartezeit vorbei.' },
];

export function Nearby({ allowMotion }) {
  const [situation, setSituation] = useState(situations[0]);
  const [radius, setRadius] = useState(500);
  const r = 26 + radius / 1000 * 118;
  return (
    <div className="ld-nearby">
      <div className="ld-nearby-map">
        <svg viewBox="0 0 320 320" role="img" aria-label={`Karte mit Umkreis von ${radius} Metern um den Laden`}>
          <defs>
            <radialGradient id="ld-zone"><stop offset="0" stopColor="#d6b98c" stopOpacity=".32" /><stop offset="1" stopColor="#d6b98c" stopOpacity=".06" /></radialGradient>
          </defs>
          <rect width="320" height="320" rx="28" fill="#141217" />
          <g stroke="rgba(244,240,232,.09)" strokeWidth="10" strokeLinecap="round" fill="none">
            <path d="M-10 92 L330 70" /><path d="M-10 214 L330 236" /><path d="M96 -10 L76 330" /><path d="M226 -10 L250 330" />
          </g>
          <g stroke="rgba(244,240,232,.05)" strokeWidth="4" fill="none">
            <path d="M-10 150 Q160 130 330 160" /><path d="M160 -10 Q150 160 172 330" /><path d="M20 300 L300 24" />
          </g>
          <circle cx="160" cy="160" r={r} fill="url(#ld-zone)" stroke="#d6b98c" strokeOpacity=".7" strokeDasharray="4 6" className="ld-zone" />
          {allowMotion && <circle cx="160" cy="160" r={r} fill="none" stroke="#d6b98c" className="ld-ping" />}
          <g className={allowMotion ? 'ld-walker' : undefined}>
            <circle cx="40" cy="250" r="7" fill="#f4f0e8" />
            <circle cx="40" cy="250" r="13" fill="none" stroke="#f4f0e8" strokeOpacity=".3" />
          </g>
          <g transform="translate(160 160)">
            <circle r="17" fill="#d6b98c" />
            <path d="M-6 -4 h12 v10 h-12 z M-8 -4 l3 -5 h10 l3 5" fill="none" stroke="#0d0c0f" strokeWidth="2" strokeLinejoin="round" />
          </g>
          <text x="160" y={Math.max(18, 160 - r - 8)} textAnchor="middle" fill="#d6b98c" fontSize="12" fontWeight="600">{radius} m</text>
        </svg>
        <label className="ld-range">
          <span>Umkreis <strong>{radius} m</strong></span>
          <input type="range" min="100" max="1000" step="50" value={radius} onChange={(event) => setRadius(Number(event.target.value))} />
        </label>
      </div>
      <div className="ld-nearby-phone">
        <LockScreen small note={{ key: situation.id, shop: 'Studio Nord', text: situation.text }}
          card={<LoyaltyCard shop="Studio Nord" rank={ladder[situation.rank].name} material={materialFor(situation.rank, ladder.length, ladder[situation.rank].name)} tier={situation.rank} holder="Mika Weber" meta={situation.meta} interactive={false} />} />
      </div>
      <div className="ld-nearby-copy">
        <div className="ld-chips" role="radiogroup" aria-label="Situation">
          {situations.map((item) => (
            <button key={item.id} type="button" role="radio" aria-checked={situation.id === item.id} onClick={() => setSituation(item)}>{item.label}</button>
          ))}
        </div>
        <ul className="ld-checks">
          <li><MapPin size={17} aria-hidden="true" />Umkreis von 100 bis 1.000 m, bis zu 10 Standorte</li>
          <li><BellRing size={17} aria-hidden="true" />Text passt sich automatisch an Rang, Punkte und letzte Besuche an</li>
          <li><Clock3 size={17} aria-hidden="true" />Eigene Zeitfenster nach Wochentag und Uhrzeit</li>
        </ul>
      </div>
    </div>
  );
}

/* ───────── Eigenes Logo auf der Karte ───────── */

export const sampleBrandLogo = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle cx="100" cy="100" r="84" fill="none" stroke="#b4485f" stroke-width="12"/><path d="M58 142 L100 52 L142 142 M74 110 H126" fill="none" stroke="#b4485f" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/></svg>',
);

const brandStyles = [['foil', 'Folie'], ['emboss', 'Prägung'], ['pattern', 'Muster'], ['original', 'Original']];
const brandMaterials = ['graphite', 'bronze', 'silver', 'gold', 'platinum', 'obsidian'];

export function BrandShowcase() {
  const [style, setStyle] = useState('foil');
  const [material, setMaterial] = useState('gold');
  const brand = { logoUrl: sampleBrandLogo, style, position: 'right', scale: 1, corner: true };
  return (
    <div className="ld-brand">
      <div className="ld-brand-card">
        <LoyaltyCard brand={brand} shop="Atelier Rosa" rank={materialNames[material]} material={material} tier={brandMaterials.indexOf(material)} holder="Mika Weber" meta="Premium" />
      </div>
      <div className="ld-brand-controls">
        <div>
          <p className="ld-control-label">Wirkung</p>
          <div className="ld-seg" role="radiogroup" aria-label="Wirkung des Logos">
            {brandStyles.map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={style === id} onClick={() => setStyle(id)}>{label}</button>)}
          </div>
        </div>
        <div>
          <p className="ld-control-label">Material des Rangs</p>
          <div className="ld-swatches" role="radiogroup" aria-label="Material">
            {brandMaterials.map((id) => (
              <button key={id} type="button" role="radio" aria-checked={material === id} data-material={id} onClick={() => setMaterial(id)}>
                <span className="sr-only">{materialNames[id]}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───────── Kartenmappe ───────── */

export function CardStack() {
  return (
    <div className="ld-stack" aria-hidden="true">
      <div style={{ '--i': 0 }}><LoyaltyCard shop="Kaffeebar Ost" rank="Bronze" material="bronze" tier={1} holder="Mika Weber" meta="4 / 6" interactive={false} /></div>
      <div style={{ '--i': 1 }}><LoyaltyCard shop="Buchladen Mitte" rank="Silber" material="silver" tier={2} holder="Mika Weber" meta="2 / 8" interactive={false} /></div>
      <div style={{ '--i': 2 }}><LoyaltyCard shop="Studio Nord" rank="Gold" material="gold" tier={3} holder="Mika Weber" meta="Gold" interactive={false} /></div>
    </div>
  );
}

