import React, { useEffect, useRef, useState } from 'react';
import { BadgePercent, Plus, RotateCcw, Sparkles } from 'lucide-react';
import { LoyaltyCard, Stamp, materialFor } from './card.jsx';

/** Die Standardvorlage: vier Ränge, Rabatte auf die erste und zweite Leistung. Ziele für die Demo verkürzt. */
export const ladder = [
  { name: 'Member', goal: 5, off: [0, 0] },
  { name: 'Bronze', goal: 6, off: [5, 0] },
  { name: 'Silber', goal: 8, off: [10, 5] },
  { name: 'Gold', goal: null, off: [15, 10] },
];

const format = (value) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(value);
const start = { rank: 1, points: 3, visits: 6, stamp: null, up: false };

/** Klickbare Produktdemo: Du bist das Team, die Karte reagiert wie beim echten Kunden. */
export function LandingDemo({ industry }) {
  const [state, setState] = useState(start);
  const [said, setSaid] = useState('');
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { setState(start); }, [industry.id]);
  const rank = ladder[state.rank];
  const material = materialFor(state.rank, ladder.length, rank.name);
  const discounts = industry.services.map((service, index) => ({ service, off: rank.off[index] ?? 0 })).filter((item) => item.off);

  function book(service) {
    clearTimeout(timer.current);
    const step = ladder[state.rank];
    const total = state.points + service.points;
    let next;
    if (!step.goal) next = { ...state, visits: state.visits + 1, stamp: { id: Date.now(), points: service.points }, up: false };
    else if (total >= step.goal) next = { rank: state.rank + 1, points: 0, visits: state.visits + 1, stamp: { id: Date.now(), points: service.points }, up: true };
    else next = { ...state, points: total, visits: state.visits + 1, stamp: { id: Date.now(), points: service.points }, up: false };
    setState(next);
    setSaid(next.up ? `Aufgestiegen zu ${ladder[next.rank].name}.` : `${format(service.points)} Punkte gebucht.`);
    navigator.vibrate?.(14);
    timer.current = setTimeout(() => setState((current) => ({ ...current, stamp: null, up: false })), 2600);
  }

  const progress = rank.goal ? state.points / rank.goal : 1;
  return (
    <div className="ld-demo">
      <p className="sr-only" aria-live="polite">{said}</p>
      <div className="ld-phone">
        <div className="ld-phone-notch" aria-hidden="true" />
        <div className="ld-phone-screen">
          <p className="ld-phone-hello">Hallo,</p>
          <p className="ld-phone-name">Mika<span className="ember">.</span></p>
          <LoyaltyCard key={state.stamp?.id ?? 'card'} className={state.stamp ? 'lc-bump' : ''} shop={industry.shop} rank={rank.name}
            material={material} tier={state.rank} holder="Mika Weber" meta={rank.goal ? `${format(state.points)} / ${rank.goal}` : 'Höchster Rang'}>
            {state.stamp && <Stamp note={state.up ? 'Aufstieg' : 'Punkte'}>+{format(state.stamp.points)}</Stamp>}
          </LoyaltyCard>
          <div className="ld-phone-panel">
            {rank.goal ? <>
              <p><strong>Noch {format(rank.goal - state.points)} Punkte</strong> bis {ladder[state.rank + 1].name}</p>
              <div className="rc-meter"><i key={state.rank} style={{ '--p': progress }} /></div>
            </> : <p><strong>Ganz oben.</strong> Gold ist der höchste Rang.</p>}
            <ol className="ld-phone-ladder">
              {ladder.map((step, index) => <li key={step.name} data-state={index < state.rank ? 'done' : index === state.rank ? 'current' : 'next'}>{step.name}</li>)}
            </ol>
          </div>
          {state.up && <div className="ld-phone-up" key={'up' + state.rank}><Sparkles size={16} aria-hidden="true" /> Aufgestiegen zu <strong>{rank.name}</strong></div>}
        </div>
      </div>
      <div className="ld-counter">
        <span className="ld-eyebrow">Du bist das Team</span>
        <h3>Tipp an, was heute dran war.</h3>
        <p>{state.visits}. Besuch von Mika bei {industry.shop}. Jede Leistung bringt Punkte, die Karte im Handy reagiert sofort.</p>
        <div className="ld-services">
          {industry.services.map((service, index) => (
            <button key={service.name} type="button" className="tm-service" onClick={() => book(service)}>
              <span className="tm-service-check" aria-hidden="true"><Plus size={18} /></span>
              <strong>{service.name}</strong>
              <span className="tm-service-points">+{format(service.points)}</span>
              <small>{rank.off[index] ? <span className="tm-service-discount">−{rank.off[index]} % Rabatt</span> : 'Punkte'}</small>
            </button>
          ))}
        </div>
        <div className="ld-till" aria-label="Hinweis für die Kasse">
          <BadgePercent size={20} aria-hidden="true" />
          <p>
            <strong>An der Kasse:</strong>{' '}
            {discounts.length
              ? <>Mika ist {rank.name}. {discounts.map(({ service, off }) => `${off} % auf ${service.name}`).join(', ')}.</>
              : <>Als {rank.name} noch kein Rabatt. Ab Bronze gibt es {ladder[1].off[0]} % auf {industry.services[0].name}.</>}
          </p>
        </div>
        <div className="ld-counter-foot">
          <span>Beispielwerte aus der Standardvorlage. Punkte und Rabatte legst du mit Premium selbst fest.</span>
          <button type="button" className="button subtle" onClick={() => { setState(start); setSaid('Demo zurückgesetzt.'); }}><RotateCcw size={15} aria-hidden="true" />Zurücksetzen</button>
        </div>
      </div>
    </div>
  );
}
