import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, Check, CircleCheck, QrCode, RotateCcw, ScanLine, Scissors, Sparkles, Smartphone, WalletCards } from 'lucide-react';
import { QrImage } from './ui.jsx';
import './landing-demo.css';

const steps = [
  { title: 'Karte zeigen', description: 'Mika öffnet seine Karte und zeigt seinen persönlichen QR-Code.', icon: Smartphone },
  { title: 'Leistung wählen', description: 'Das Shop-Team scannt die Karte und wählt den gebuchten Service.', icon: Scissors },
  { title: 'Punkte buchen', description: 'Rangvio trägt die Punkte ein und aktualisiert den Rang.', icon: CircleCheck },
];

const services = [
  { id: 'cut', name: 'Haarschnitt', points: 4 },
  { id: 'beard', name: 'Bartpflege', points: 2 },
  { id: 'both', name: 'Haarschnitt & Bart', points: 6 },
];

const ranks = [
  { name: 'Silber', target: 10, next: 'Gold', haircutDiscount: 5 },
  { name: 'Gold', target: 12, next: 'Platin', haircutDiscount: 10 },
];

const initialVisit = { step: 0, points: 6, rankIndex: 0, booking: null };

function CustomerPreview({ points, rankIndex, step }) {
  const rank = ranks[rankIndex];

  return (
    <figure className="rd-preview" data-step={step}>
      <figcaption><WalletCards size={17} aria-hidden="true" /> Kundenkarte</figcaption>
      <div className="rd-phone">
        <div className="rd-phone-camera" aria-hidden="true" />
        <div className="rd-phone-title">
          <span className="rd-store-mark" aria-hidden="true"><Scissors size={15} /></span>
          <span><strong>Studio Nord</strong><small>Mikas Treuekarte</small></span>
        </div>
        <div className={'rd-pass rd-pass-' + rank.name.toLowerCase()}>
          <span>Dein Rang</span>
          <strong className="rd-tier">{rank.name}</strong>
          <div className="rd-pass-meta">
            <span>Bis {rank.next}</span>
            <strong>{points} / {rank.target}</strong>
          </div>
          <progress aria-label={`Punkte bis ${rank.next}`} value={points} max={rank.target} />
        </div>
        <div className="rd-phone-qr">
          <QrImage value="rangvio-demo:studio-nord:mika-weber" label="QR-Code der Beispielkarte" />
          {step === 1 && <i className="rd-scan-flash" aria-hidden="true" />}
          <span>Beim Besuch vorzeigen</span>
        </div>
        <div className="rd-phone-benefit">
          <Sparkles size={15} aria-hidden="true" /> {rank.haircutDiscount} % auf Haarschnitte
        </div>
      </div>
    </figure>
  );
}

export function LandingDemo({ allowMotion = true }) {
  const [visit, setVisit] = useState(initialVisit);
  const [selection, setSelection] = useState(services[0].id);
  const actionHeading = useRef(null);
  const moveFocus = useRef(false);
  const inputName = useId();
  const service = services.find((item) => item.id === selection);
  const rank = ranks[visit.rankIndex];

  useEffect(() => {
    if (!moveFocus.current) return;
    actionHeading.current?.focus({ preventScroll: true });
    moveFocus.current = false;
  }, [visit.step]);

  function scanCard() {
    moveFocus.current = true;
    setVisit({ ...visit, step: 1 });
  }

  function bookVisit(event) {
    event.preventDefault();
    const points = visit.points + service.points;
    const advanced = points >= rank.target;
    const rankIndex = advanced ? 1 : 0;
    moveFocus.current = true;
    setVisit({
      step: 2,
      points: advanced ? 0 : points,
      rankIndex,
      booking: { name: service.name, points: service.points, advanced, rank: ranks[rankIndex].name },
    });
  }

  function reset() {
    moveFocus.current = true;
    setSelection(services[0].id);
    setVisit(initialVisit);
  }

  return (
    <section className="rangvio-demo" id="demo" aria-labelledby="rd-title" data-motion={allowMotion || undefined}>
      <div className="rd-inner">
        <header className="rd-heading">
          <div>
            <h2 id="rd-title">Ein Besuch bei Rangvio</h2>
            <p>Du buchst einen Haarschnitt und siehst, was auf der Kundenkarte passiert.</p>
          </div>
          <span className="rd-demo-label"><span aria-hidden="true" /> Demo mit Beispieldaten</span>
        </header>
        <div className="rd-workspace">
          <aside className="rd-steps" aria-label="Ablauf im Laden">
            <ol>
              {steps.map(({ title, description, icon: Icon }, index) => (
                <li key={title} aria-current={index === visit.step ? 'step' : undefined}>
                  <span className="rd-step-icon" aria-hidden="true">{index < visit.step ? <Check size={18} /> : <Icon size={18} />}</span>
                  <div><strong>{title}</strong><p>{description}</p></div>
                </li>
              ))}
            </ol>
          </aside>
          <CustomerPreview points={visit.points} rankIndex={visit.rankIndex} step={visit.step} />
          <div className="rd-barber">
            <div className="rd-barber-header"><Scissors size={17} aria-hidden="true" /> Barber-Ansicht</div>
            {visit.step === 0 && (
              <div className="rd-scan">
                <div className="rd-scan-frame" aria-hidden="true"><QrCode size={45} strokeWidth={1.45} /></div>
                <h3 ref={actionHeading} tabIndex={-1}>Kundenkarte scannen</h3>
                <p>Mika hält seine Karte bereit. Starte den Scan mit einem Klick.</p>
                <button className="rd-action" type="button" onClick={scanCard}><ScanLine size={18} aria-hidden="true" /> Karte scannen</button>
              </div>
            )}
            {visit.step === 1 && (
              <form className="rd-booking" onSubmit={bookVisit}>
                <div className="rd-recognized"><Check size={16} aria-hidden="true" /> Mika Weber · {rank.name}</div>
                <h3 ref={actionHeading} tabIndex={-1} id="rd-booking-title">Leistung auswählen</h3>
                <fieldset aria-labelledby="rd-booking-title">
                  {services.map((item) => (
                    <label key={item.id} className="rd-service">
                      <input type="radio" name={inputName} value={item.id} checked={selection === item.id} onChange={() => setSelection(item.id)} />
                      <span>{item.name}</span>
                      <strong>+{item.points} P.</strong>
                    </label>
                  ))}
                </fieldset>
                <button className="rd-action" type="submit">{service.points} Punkte buchen <ArrowRight size={18} aria-hidden="true" /></button>
              </form>
            )}
            {visit.step === 2 && (
              <div className="rd-result">
                <div className="rd-result-icon"><Check size={30} aria-hidden="true" /></div>
                <h3 ref={actionHeading} tabIndex={-1}>{visit.booking.points} Punkte gebucht</h3>
                <p>{visit.booking.name} für Mika Weber</p>
                <div className="rd-result-detail">
                  <strong>{visit.booking.advanced ? `Aufstieg auf ${visit.booking.rank}` : 'Karte aktualisiert'}</strong>
                  <span>{visit.booking.advanced ? 'Die Punkte für den nächsten Rang zählen ab null.' : 'Mikas aktueller Stand ist auf der Karte sichtbar.'}</span>
                </div>
                <button className="rd-reset" type="button" onClick={reset}><RotateCcw size={16} aria-hidden="true" /> Demo neu starten</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
