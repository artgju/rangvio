import React, { useEffect, useRef, useState } from 'react';
import { CircleCheck, Plus, RotateCcw, Sparkles } from 'lucide-react';
import { LoyaltyCard, Stamp, materialFor, materialNames } from './card.jsx';

export const ladder = [
  { name: 'Member', goal: 5 },
  { name: 'Bronze', goal: 6 },
  { name: 'Silber', goal: 8 },
  { name: 'Gold', goal: 10 },
  { name: 'Obsidian', goal: null },
];

const format = (value) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(value);

/** Klickbare Produktdemo: Du bist das Team, die Karte reagiert wie beim echten Gast. */
export function LandingDemo({ industry }) {
  const [state, setState] = useState({ rank: 1, points: 3, visits: 6, stamp: null, up: false });
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { setState({ rank: 1, points: 3, visits: 6, stamp: null, up: false }); }, [industry.id]);
  const rank = ladder[state.rank];
  const material = materialFor(state.rank, ladder.length, rank.name);

  function book(service) {
    clearTimeout(timer.current);
    setState((current) => {
      const step = ladder[current.rank];
      if (!step.goal) return { ...current, visits: current.visits + 1, stamp: { id: Date.now(), points: service.points }, up: false };
      const total = current.points + service.points;
      if (total >= step.goal) {
        return { rank: current.rank + 1, points: 0, visits: current.visits + 1, stamp: { id: Date.now(), points: service.points }, up: true };
      }
      return { ...current, points: total, visits: current.visits + 1, stamp: { id: Date.now(), points: service.points }, up: false };
    });
    navigator.vibrate?.(14);
    timer.current = setTimeout(() => setState((current) => ({ ...current, stamp: null, up: false })), 2600);
  }

  const progress = rank.goal ? state.points / rank.goal : 1;
  return (
    <div className="ld-demo">
      <div className="ld-phone" aria-live="polite">
        <div className="ld-phone-notch" aria-hidden="true" />
        <div className="ld-phone-screen">
          <p className="ld-phone-hello">Hallo,</p>
          <p className="ld-phone-name serif">Mika<span className="ember">.</span></p>
          <LoyaltyCard key={state.stamp?.id ?? 'card'} className={state.stamp ? 'lc-bump' : ''} shop={industry.shop} rank={rank.name}
            material={material} tier={state.rank} holder="Mika Weber" meta={rank.goal ? `${format(state.points)} / ${rank.goal}` : materialNames[material]}>
            {state.stamp && <Stamp note={state.up ? 'Aufstieg' : 'Punkte'}>+{format(state.stamp.points)}</Stamp>}
          </LoyaltyCard>
          <div className="ld-phone-panel">
            {rank.goal ? <>
              <p><strong>Noch {format(rank.goal - state.points)}</strong> bis {ladder[state.rank + 1].name}</p>
              <div className="rc-meter"><i key={state.rank} style={{ '--p': progress }} /></div>
            </> : <p><strong>Ganz oben.</strong> Obsidian ist der Gipfel.</p>}
            <ol className="ld-phone-ladder">
              {ladder.map((step, index) => <li key={step.name} data-state={index < state.rank ? 'done' : index === state.rank ? 'current' : 'next'}>{step.name}</li>)}
            </ol>
          </div>
          {state.up && <div className="ld-phone-up" key={'up' + state.rank}><Sparkles size={16} /> Aufgestiegen zu <strong>{rank.name}</strong></div>}
        </div>
      </div>
      <div className="ld-counter">
        <span className="kicker">Du bist das Team</span>
        <h3>Tipp an, was heute <em className="serif">dran</em> war.</h3>
        <p>{state.visits}. Besuch von Mika bei {industry.shop}. Jede Leistung bringt Punkte, die Karte reagiert sofort.</p>
        <div className="ld-services">
          {industry.services.map((service) => (
            <button key={service.name} type="button" className="tm-service" onClick={() => book(service)}>
              <span className="tm-service-check" aria-hidden="true"><Plus size={18} /></span>
              <strong>{service.name}</strong>
              <span className="tm-service-points">+{format(service.points)}</span>
              <small>Punkte</small>
            </button>
          ))}
        </div>
        <div className="ld-counter-foot">
          <span><CircleCheck size={16} aria-hidden="true" /> Rabatte je Rang greifen automatisch</span>
          <button type="button" className="button subtle" onClick={() => setState({ rank: 1, points: 3, visits: 6, stamp: null, up: false })}><RotateCcw size={15} />Zurücksetzen</button>
        </div>
      </div>
    </div>
  );
}
