import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Camera, Check, ChevronRight, CircleCheck, KeyRound, ScanLine, Scissors, Store, X } from 'lucide-react';
import { api, cardHref, pointLabel, requestId, shopPath } from './api.js';
import { Button, Chip, CopyField, DemoCardLink, Field, Notice } from './ui.jsx';

export function Scanner({ onScan, onClose }) {
  const video = useRef(null);
  const onRead = useRef(onScan);
  onRead.current = onScan;
  const [status, setStatus] = useState('Kamera wird geöffnet …');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let controls;
    let stream;
    let decoded = false;
    const stop = () => {
      for (const track of stream?.getTracks() ?? []) track.stop();
      controls?.stop();
    };
    async function start() {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setError('Die Kamera braucht eine sichere Verbindung (HTTPS). Du kannst den Code unten eingeben.');
        return;
      }
      try {
        const { BrowserQRCodeReader } = await import('@zxing/browser');
        if (!active) return;
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' } },
        });
        if (!active) { stop(); return; }
        controls = await new BrowserQRCodeReader().decodeFromStream(stream, video.current, (result) => {
          if (!result || decoded || !active) return;
          decoded = true;
          stop();
          onRead.current(result.getText());
        });
        if (active && !decoded) setStatus('Halte den QR-Code in den Rahmen.');
        else stop();
      } catch (err) {
        stop();
        if (!active) return;
        setError(err.name === 'NotAllowedError'
          ? 'Der Kamerazugriff wurde nicht erlaubt. Prüfe die Berechtigung oder gib den Code unten ein.'
          : 'Die Kamera ist gerade nicht verfügbar. Gib den Code unten ein.');
      }
    }
    start();
    return () => { active = false; stop(); };
  }, []);

  return (
    <div className="camera-panel">
      <div className="camera-head"><strong>Kamera</strong><Button variant="subtle" aria-label="Kamera schließen" className="icon-button" onClick={onClose}><X size={19} /></Button></div>
      <Notice>{error}</Notice>
      {!error && <><div className="camera-preview"><video ref={video} playsInline muted autoPlay /><div className="camera-guide" aria-hidden="true" /></div><p className="fine" role="status">{status}</p></>}
    </div>
  );
}

function CustomerSummary({ card }) {
  return (
    <div className="customer-summary">
      <span className="avatar" aria-hidden="true">{card.name.trim().slice(0, 1).toLocaleUpperCase('de-DE')}</span>
      <div><h2>{card.name}</h2><span>{pointLabel(card.points)} Punkte {card.nextRank ? 'in diesem Rang' : 'im höchsten Rang'}</span></div>
      <Chip tone="blue">{card.rank.name}</Chip>
    </div>
  );
}

function Recovery({ shop }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reissued, setReissued] = useState(null);

  async function recover(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const { card } = await api(shopPath(shop.id) + '/recover', {
        method: 'POST', body: { name: fields.get('name'), street: fields.get('street'), verified: fields.get('verified') === 'on' },
      });
      setReissued(card);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (reissued) {
    const path = cardHref(reissued.token);
    return (
      <section className="panel recovery">
        <Notice tone="success">Die Ersatzkarte ist bereit. Die alte Karte wurde gesperrt, Punkte und Rang wurden übernommen.</Notice>
        <CustomerSummary card={reissued} />
        <p>Gib den neuen Kartenlink nur an die geprüfte Person weiter.</p>
        <CopyField label="Neuer Kartenlink" value={location.origin + path} />
        <a className="button outline" href={path} target="_blank" rel="noreferrer">Ersatzkarte öffnen <ChevronRight size={17} /></a>
        <Button variant="subtle" onClick={() => setReissued(null)}>Weiteren Kunden suchen</Button>
      </section>
    );
  }
  return (
    <section className="panel recovery">
      <div className="panel-heading"><span className="section-icon"><KeyRound size={22} /></span><div><h2>Karte wiederherstellen</h2><p>Prüfe im Laden den Namen und die Straße der Person anhand ihres Ausweises.</p></div></div>
      <form className="stack" onSubmit={recover}>
        <Notice>{error}</Notice>
        <Field label="Vor- und Nachname"><input name="name" minLength={2} maxLength={100} required /></Field>
        <Field label="Straße und Hausnummer"><input name="street" minLength={2} maxLength={120} required /></Field>
        <label className="consent"><input type="checkbox" name="verified" required /><span>Ich habe die Person vor Ort geprüft. Die Daten stimmen überein.</span></label>
        <p className="fine">Speichere keine Ausweiskopie. Mit einer neuen Karte wird die bisherige gesperrt.</p>
        <Button type="submit" busy={busy}>Ersatzkarte erstellen <ChevronRight size={17} /></Button>
      </form>
    </section>
  );
}

function BookingConfirmation({ booking, onReset }) {
  const advanced = booking.previousRank !== booking.rank;
  return (
    <section className="panel booking-complete">
      <span className="booking-check"><Check size={32} /></span>
      <h2>Besuch gebucht</h2>
      <p><strong>{pointLabel(booking.pointsEarned)} Punkte</strong> wurden für diesen Besuch erfasst.</p>
      {advanced && <Notice tone="success">Aufstieg zu {booking.rank}. Die Punkte im neuen Rang starten bei null.</Notice>}
      <Button onClick={onReset}><ScanLine size={19} />Nächste Karte scannen</Button>
    </section>
  );
}

export function Barber({ shop, platformActive, embedded = false, demo = false }) {
  const [view, setView] = useState('visits');
  const [camera, setCamera] = useState(false);
  const [enteredCode, setEnteredCode] = useState('');
  const [found, setFound] = useState(null);
  const [selected, setSelected] = useState([]);
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submission = useRef(null);
  const blockMessage = !platformActive ? 'Rangvio ist momentan pausiert.' : !shop.active ? 'Dein Shop ist momentan pausiert.' : '';

  function reset(openCamera = false) {
    setFound(null);
    setSelected([]);
    setReceipt(null);
    setEnteredCode('');
    setError('');
    submission.current = null;
    setCamera(openCamera);
  }

  async function scan(code) {
    setCamera(false);
    setBusy(true);
    setError('');
    try {
      const { card } = await api(shopPath(shop.id) + '/scan', { method: 'POST', body: { qrCode: code.trim() } });
      setFound({ card, code: code.trim() });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function toggleService(id) {
    submission.current = null;
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  async function book() {
    if (busy || selected.length === 0) return;
    setBusy(true);
    setError('');
    submission.current ??= requestId();
    try {
      const { booking } = await api(shopPath(shop.id) + '/visits', {
        method: 'POST',
        body: { qrCode: found.code, serviceIds: selected, requestId: submission.current },
      });
      setReceipt(booking);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const eligible = found?.card.services.filter((service) => service.active) ?? [];
  const earned = eligible.reduce((sum, service) => selected.includes(service.id) ? sum + Number(service.points) : sum, 0);
  const Scope = embedded ? 'section' : 'main';

  return (
    <Scope id={embedded ? undefined : 'main'} className="barber-workspace">
      <div className="workspace-heading">
        <span className="eyebrow"><Store size={15} />{shop.name}</span>
        <h1>Im Shop</h1>
        <p>Besuche buchen und Kundenkarten vor Ort wiederherstellen.</p>
        {demo && shop.active && platformActive && <div className="panel-actions"><DemoCardLink slug={shop.slug} /></div>}
      </div>
      <nav className="mode-nav" aria-label="Shopaufgaben">
        <button type="button" aria-current={view === 'visits' ? 'page' : undefined} onClick={() => { setView('visits'); reset(); }}><ScanLine size={18} /> Besuche</button>
        <button type="button" aria-current={view === 'recovery' ? 'page' : undefined} onClick={() => { setView('recovery'); reset(); }}><KeyRound size={17} /> Kartenservice</button>
      </nav>
      {blockMessage ? <Notice tone="info">{blockMessage}</Notice> :
        view === 'recovery' ? <Recovery shop={shop} /> :
          receipt ? <BookingConfirmation booking={receipt} onReset={() => reset(true)} /> :
            found ? (
              <section className="panel booking-panel">
                <Button variant="subtle" disabled={busy} onClick={() => reset()}><ArrowLeft size={16} />Andere Karte</Button>
                <CustomerSummary card={found.card} />
                <h2>Dienstleistungen wählen</h2>
                <div className="service-grid">
                  {eligible.map((service) => {
                    const discount = Number(found.card.rank.discounts[service.id]);
                    return (
                      <button key={service.id} type="button" className="service-option" aria-pressed={selected.includes(service.id)} disabled={busy} onClick={() => toggleService(service.id)}>
                        <span className="service-symbol"><Scissors size={17} /></span>
                        <span className="service-name"><strong>{service.name}</strong>{discount > 0 && <small>{pointLabel(discount)} % Rabatt</small>}</span>
                        <span className="service-value">+{pointLabel(service.points)} <span>Pkt.</span></span>
                      </button>
                    );
                  })}
                  {eligible.length === 0 && <Notice tone="info">Dieser Shop hat noch keine aktiven Dienstleistungen.</Notice>}
                </div>
                <Notice>{error}</Notice>
                <div className="booking-submit">
                  <span><small>Punkte für den Besuch</small><strong>{pointLabel(earned)}</strong></span>
                  <Button onClick={book} busy={busy} disabled={!selected.length}><CircleCheck size={17} />Besuch buchen</Button>
                </div>
              </section>
            ) : (
              <section className="panel scan-entry">
                <div className="scanner-art"><ScanLine size={43} strokeWidth={1.5} /></div>
                <h2>Kundenkarte scannen</h2>
                <p>Scanne den persönlichen QR-Code auf dem Handy deines Kunden.</p>
                {!camera ? <Button className="large" onClick={() => setCamera(true)} busy={busy}><Camera size={18} />Kamera öffnen</Button> :
                  <Scanner onScan={scan} onClose={() => setCamera(false)} />}
                <Notice>{error}</Notice>
                <details className="manual-entry">
                  <summary>Code manuell eingeben</summary>
                  <form onSubmit={(event) => { event.preventDefault(); if (enteredCode.trim()) scan(enteredCode); }}>
                    <Field label="Persönlicher Kartencode"><input value={enteredCode} onChange={(event) => setEnteredCode(event.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck="false" maxLength={200} required /></Field>
                    <Button type="submit" variant="secondary" busy={busy}>Karte finden</Button>
                  </form>
                </details>
              </section>
            )}
    </Scope>
  );
}
