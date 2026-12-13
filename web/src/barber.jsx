import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Camera, ChevronRight, CircleCheck, KeyRound, Plus, RotateCcw, ScanLine, Sparkles, X } from 'lucide-react';
import { api, cardHref, pointLabel, requestId, shopPath } from './api.js';
import { Button, CopyField, DemoCardLink, Field, Notice, newTab } from './ui.jsx';
import { LoyaltyCard, Stamp, materialFor } from './card.jsx';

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

function relative(value) {
  if (!value) return null;
  const days = Math.round((Date.now() - new Date(value).getTime()) / 86_400_000);
  if (days <= 0) return 'heute';
  if (days === 1) return 'gestern';
  if (days < 14) return `vor ${days} Tagen`;
  if (days < 60) return `vor ${Math.round(days / 7)} Wochen`;
  return `vor ${Math.round(days / 30)} Monaten`;
}

function CustomerSummary({ card }) {
  const ladder = card.ladder ?? [card.rank];
  const index = card.rankIndex ?? 0;
  const material = materialFor(index, ladder.length, card.rank.name);
  const visits = card.activity?.visits;
  const last = relative(card.activity?.lastVisitAt);
  return (
    <div className="tm-guest">
      <div className="tm-guest-card"><LoyaltyCard brand={card.brand} shop={card.shopName} rank={card.rank.name} material={material} tier={index} holder={card.name}
        meta={card.nextRank ? `${pointLabel(card.points)} / ${pointLabel(card.rank.pointsRequired)}` : `${pointLabel(card.points)} Pkt.`} /></div>
      <div className="tm-guest-copy">
        <span className="kicker">{visits === undefined ? 'Stammgast' : visits === 0 ? 'Erster Besuch' : `${visits + 1}. Besuch`}</span>
        <h2>{card.name}</h2>
        <p>{visits ? <>Zuletzt da {last}. </> : <>Zum ersten Mal hier. Begrüß ihn persönlich. </>}
          {card.nextRank ? <>Noch <strong>{pointLabel(Math.max(0, card.rank.pointsRequired - card.points))} Punkte</strong> bis {card.nextRank.name}.</> : <>Höchster Rang.</>}</p>
      </div>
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
        <a className="button outline" href={path} {...newTab}>Ersatzkarte öffnen <ChevronRight size={17} /></a>
        <Button variant="subtle" onClick={() => setReissued(null)}>Weiteren Kunden suchen</Button>
      </section>
    );
  }
  return (
    <section className="panel recovery">
      <div className="panel-heading"><span className="section-icon"><KeyRound size={22} /></span><div><h2>Karte ersetzen</h2><p>Prüfe im Laden den Namen und die Straße der Person anhand ihres Ausweises.</p></div></div>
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

function DemoRank({ card, busy, onPick }) {
  const [nearUp, setNearUp] = useState(true);
  const ladder = card.ladder ?? [];
  if (ladder.length < 2) return null;
  return (
    <div className="tm-demo-rank">
      <div className="tm-demo-rank-head">
        <span><RotateCcw size={15} /><strong>Demo</strong> Rang setzen</span>
        <label><input type="checkbox" checked={nearUp} onChange={(event) => setNearUp(event.target.checked)} />Kurz vor Aufstieg</label>
      </div>
      <div className="tm-demo-rank-chips">
        {ladder.map((rank, index) => (
          <button key={rank.id} type="button" disabled={busy} aria-pressed={index === card.rankIndex}
            onClick={() => onPick(rank.id, nearUp && index < ladder.length - 1)}>{rank.name}</button>
        ))}
      </div>
    </div>
  );
}

function BookingConfirmation({ booking, card, onReset, replay = null, busy = false }) {
  const advanced = booking.previousRank !== booking.rank;
  const ladder = card?.ladder ?? [];
  const index = card?.rankIndex ?? 0;
  const material = card ? materialFor(index, ladder.length, card.rank.name) : 'graphite';
  return (
    <section className="panel tm-done" data-advanced={advanced || undefined}>
      {card && <div className="tm-done-card"><LoyaltyCard brand={card.brand} shop={card.shopName} rank={card.rank.name} material={material} tier={index} holder={card.name}
        meta={card.nextRank ? `${pointLabel(card.points)} / ${pointLabel(card.rank.pointsRequired)}` : `${pointLabel(card.points)} Pkt.`}>
        <Stamp note={advanced ? 'Aufstieg' : 'Punkte'}>+{pointLabel(booking.pointsEarned)}</Stamp>
      </LoyaltyCard></div>}
      <div className="tm-done-copy">
        <span className="kicker">Gebucht</span>
        <h2>{advanced ? <>Aufgestiegen zu <em className="serif">{booking.rank}</em>.</> : <>Stempel sitzt.</>}</h2>
        <p>{pointLabel(booking.pointsEarned)} Punkte für {booking.services?.map((service) => service.name).join(' + ') || 'diesen Besuch'}.
          {advanced ? ' Sag es ihm. Das ist sein Moment. Die Punkte im neuen Rang starten bei null.' : ' Die Karte des Gasts aktualisiert sich von selbst.'}</p>
        <Button className="large" onClick={onReset}><ScanLine size={19} />Nächster Gast</Button>
        {replay && <Button variant="outline" className="large" busy={busy} onClick={replay}><RotateCcw size={18} />Aufstieg nochmal zeigen</Button>}
      </div>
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
      navigator.vibrate?.(20);
      setFound({ card, code: code.trim() });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function setDemoRank(rankId, nearUp) {
    if (!found) return;
    setBusy(true);
    setError('');
    try {
      const { card } = await api(shopPath(shop.id) + '/demo-rank', { method: 'POST', body: { qrCode: found.code, rankId, nearUp } });
      setFound({ ...found, card: { ...card, activity: card.activity ?? found.card.activity } });
      setReceipt(null);
      setSelected([]);
      submission.current = null;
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
      const { booking, card } = await api(shopPath(shop.id) + '/visits', {
        method: 'POST',
        body: { qrCode: found.code, serviceIds: selected, requestId: submission.current },
      });
      navigator.vibrate?.([15, 50, 25]);
      setReceipt({ booking, card: { ...card, ladder: card.ladder, activity: found.card.activity } });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const eligible = found?.card.services.filter((service) => service.active) ?? [];
  const earned = eligible.reduce((sum, service) => selected.includes(service.id) ? sum + Number(service.points) : sum, 0);
  const goal = Number(found?.card.rank.pointsRequired);
  const willAdvance = Boolean(found?.card.nextRank && earned > 0 && found.card.points + earned >= goal);
  const after = found ? Math.min(goal || Infinity, found.card.points + earned) : 0;
  const Scope = embedded ? 'section' : 'main';

  return (
    <Scope id={embedded ? undefined : 'main'} className="barber-workspace">
      {!embedded && <div className="workspace-heading">
        <span className="eyebrow">{shop.name}</span>
        <h1>Am <em className="serif">Tresen</em>.</h1>
        {demo && shop.active && platformActive && <div className="panel-actions"><DemoCardLink slug={shop.slug} /></div>}
      </div>}
      <nav className="mode-nav" aria-label="Aufgaben im Shop">
        <button type="button" aria-current={view === 'visits' ? 'page' : undefined} onClick={() => { setView('visits'); reset(); }}><ScanLine size={17} /> Besuch buchen</button>
        <button type="button" aria-current={view === 'recovery' ? 'page' : undefined} onClick={() => { setView('recovery'); reset(); }}><KeyRound size={16} /> Karte ersetzen</button>
      </nav>
      {blockMessage ? <Notice tone="info">{blockMessage}</Notice> :
        view === 'recovery' ? <Recovery shop={shop} /> :
          receipt ? <BookingConfirmation booking={receipt.booking} card={receipt.card} onReset={() => reset(!demo)}
            replay={demo && receipt.booking.previousRank !== receipt.booking.rank ? () => {
              const previous = receipt.card.ladder?.find((rank) => rank.name === receipt.booking.previousRank);
              if (previous) setDemoRank(previous.id, true);
            } : null} busy={busy} /> :
            found ? (
              <section className="panel tm-booking">
                <Button variant="subtle" className="tm-back" disabled={busy} onClick={() => reset()}><ArrowLeft size={16} />Andere Karte</Button>
                <CustomerSummary card={found.card} />
                {demo && <DemoRank card={found.card} busy={busy} onPick={setDemoRank} />}
                <div className="tm-services-head"><h3>Was war heute dran?</h3><small>Mehrfachauswahl möglich</small></div>
                <div className="tm-services">
                  {eligible.map((service) => {
                    const discount = Number(found.card.rank.discounts[service.id]);
                    const on = selected.includes(service.id);
                    return (
                      <button key={service.id} type="button" className="tm-service" aria-pressed={on} disabled={busy} onClick={() => toggleService(service.id)}>
                        <span className="tm-service-check" aria-hidden="true">{on ? <CircleCheck size={20} /> : <Plus size={18} />}</span>
                        <strong>{service.name}</strong>
                        <span className="tm-service-points">+{pointLabel(service.points)}</span>
                        {discount > 0 ? <small className="tm-service-discount">−{pointLabel(discount)} % für diesen Rang</small> : <small>Punkte</small>}
                      </button>
                    );
                  })}
                  {eligible.length === 0 && <Notice tone="info">Dieser Shop hat noch keine aktiven Leistungen.</Notice>}
                </div>
                <Notice>{error}</Notice>
                <div className="tm-submit" data-advance={willAdvance || undefined}>
                  <div className="tm-submit-info">
                    {willAdvance ? <span className="tm-advance"><Sparkles size={16} />Steigt heute auf: <strong>{found.card.nextRank.name}</strong></span>
                      : <span><small>Nach dem Besuch</small><strong>{found.card.nextRank ? `${pointLabel(after)} / ${pointLabel(goal)}` : `+${pointLabel(earned)}`}</strong></span>}
                    {found.card.nextRank && <span className="tm-mini-meter"><i style={{ '--from': Math.min(1, found.card.points / goal), '--to': Math.min(1, after / goal) }} /></span>}
                  </div>
                  <Button className="large" onClick={book} busy={busy} disabled={!selected.length}>Stempeln · +{pointLabel(earned)}</Button>
                </div>
              </section>
            ) : (
              <section className="panel tm-scan">
                <div className="tm-scan-copy">
                  <span className="kicker">Bereit</span>
                  <h2>Nächster <em className="serif">Gast</em>?</h2>
                  <p>Scanne den Code auf seinem Handy. Danach Leistung antippen, stempeln, fertig.</p>
                  <div className="panel-actions">
                    {!camera && <Button className="large" onClick={() => setCamera(true)} busy={busy}><Camera size={19} />Karte scannen</Button>}
                    {demo && <Button variant="outline" className="large" busy={busy} onClick={async () => {
                      setBusy(true);
                      try { const { card } = await api(shopPath(shop.id) + '/sample'); await scan(card.qrCode); } catch (err) { setError(err.message); setBusy(false); }
                    }}><Sparkles size={17} />Beispielgast scannen</Button>}
                  </div>
                  <Notice>{error}</Notice>
                  <details className="manual-entry">
                    <summary>Code von Hand eingeben</summary>
                    <form onSubmit={(event) => { event.preventDefault(); if (enteredCode.trim()) scan(enteredCode); }}>
                      <Field label="Persönlicher Kartencode"><input value={enteredCode} onChange={(event) => setEnteredCode(event.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck="false" maxLength={200} required /></Field>
                      <Button type="submit" variant="secondary" busy={busy}>Karte finden</Button>
                    </form>
                  </details>
                </div>
                <div className="tm-scan-visual">
                  {camera ? <Scanner onScan={scan} onClose={() => setCamera(false)} /> : (
                    <button type="button" className="tm-viewfinder" onClick={() => setCamera(true)} aria-label="Kamera öffnen">
                      <span className="tm-corners" aria-hidden="true" /><span className="tm-laser" aria-hidden="true" />
                      <ScanLine size={40} strokeWidth={1.4} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </section>
            )}
    </Scope>
  );
}
