import React, { useMemo, useRef, useState } from 'react';
import { BellRing, Clock3, Crosshair, Link2, MapPin, Plus, Radar, Save, Trash2 } from 'lucide-react';
import { api, shopPath } from './api.js';
import { Button, Field, Notice, Toggle } from './ui.jsx';
import {
  chooseNearby, defaultNearby, nearbyLimits, nearbyVariables, scenarioInfo, scenarioOrder, validateNearby,
} from '../../server/core/nearby-rules.mjs';
import './studio.css';

const weekdays = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const uid = (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 9)}`;

/** Liest Koordinaten aus einem geteilten Kartenlink (Google Maps, Apple Karten) oder aus „52.52, 13.40“. */
export function coordinatesFrom(text) {
  const patterns = [/@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/u, /[?&](?:q|ll|query|sll)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/u, /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/u, /^\s*(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)\s*$/u];
  for (const pattern of patterns) {
    const match = pattern.exec(decodeURIComponent(text));
    if (match) return { latitude: Number(match[1]), longitude: Number(match[2]) };
  }
  return null;
}

function personas(shop) {
  const ranks = shop.ranks;
  const best = [...shop.services].filter((service) => service.active).sort((a, b) => b.points - a.points)[0];
  const first = ranks[0];
  const second = ranks[1] ?? first;
  const top = ranks.at(-1);
  const base = { shop: shop.name, bestPoints: best?.points ?? 0, bestService: best?.name ?? '' };
  const near = Math.max(0.5, Math.min(best?.points ?? 1, (first.pointsRequired ?? 1) / 3));
  return [
    { id: 'nearUp', label: 'Mika · kurz vor Aufstieg', guest: { ...base, name: 'Mika Weber', rank: first.name, nextRank: second.name, missing: near, visits: 5, daysAway: 9, top: false } },
    { id: 'comeback', label: 'Lea · 45 Tage weg', guest: { ...base, name: 'Lea Hoffmann', rank: second.name, nextRank: ranks[2]?.name ?? null, missing: (second.pointsRequired ?? 10) * 0.7, visits: 8, daysAway: 45, top: false } },
    { id: 'newbie', label: 'Tom · neu dabei', guest: { ...base, name: 'Tom Becker', rank: first.name, nextRank: second.name, missing: first.pointsRequired ?? 10, visits: 0, daysAway: null, top: false } },
    { id: 'top', label: `Sara · ${top.name}`, guest: { ...base, name: 'Sara Yilmaz', rank: top.name, nextRank: null, missing: 0, visits: 31, daysAway: 6, top: true } },
    { id: 'default', label: 'Jonas · Stammgast', guest: { ...base, name: 'Jonas Klein', rank: second.name, nextRank: ranks[2]?.name ?? null, missing: (second.pointsRequired ?? 10) * 0.8, visits: 4, daysAway: 5, top: false } },
  ];
}

/** Zeitpunkt für die Simulation: der nächste passende Wochentag zur gewählten Uhrzeit. */
function simulatedDate(day, time) {
  const now = new Date();
  const [hour, minute] = time.split(':').map(Number);
  const date = new Date(now);
  const today = (now.getDay() + 6) % 7 + 1;
  date.setDate(now.getDate() + ((day - today + 7) % 7));
  date.setHours(hour, minute, 0, 0);
  return date;
}

function RadarView({ radius, count }) {
  const scale = radius / nearbyLimits.maxRadius;
  return (
    <div className="nb-radar" style={{ '--r': 0.32 + scale * 0.62 }} aria-hidden="true">
      <span className="nb-radar-grid" />
      <span className="nb-radar-zone"><i /><i /><i /></span>
      <span className="nb-radar-sweep" />
      {[[18, 30, 0], [72, 24, 1.2], [80, 70, 2.1], [26, 76, 3], [58, 86, 1.6], [12, 56, 2.6]].map(([x, y, delay], index) => (
        <b key={index} className="nb-guest" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${delay}s` }} />
      ))}
      <span className="nb-pin"><MapPin size={20} /></span>
      <span className="nb-radar-label">{radius} m{count > 1 ? ` · ${count} Standorte` : ''}</span>
    </div>
  );
}

function LockScreen({ shopName, message, time }) {
  const [hour, minute] = time.split(':');
  return (
    <div className="nb-phone" aria-label="Vorschau auf dem Sperrbildschirm">
      <div className="nb-phone-screen">
        <span className="nb-phone-island" />
        <span className="nb-phone-date">{new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</span>
        <span className="nb-phone-time">{hour}:{minute}</span>
        {message ? (
          <div className="nb-note" key={message.text}>
            <span className="nb-note-icon"><img src={import.meta.env.BASE_URL + 'rangvio.svg'} alt="" /></span>
            <div>
              <div className="nb-note-head"><strong>{shopName}</strong><small>Wallet · jetzt</small></div>
              <p>{message.text}</p>
            </div>
          </div>
        ) : <div className="nb-note nb-note-off"><p>Nähe-Momente sind aus. Hier erscheint nichts.</p></div>}
      </div>
    </div>
  );
}

function TextWithVariables({ value, onChange, label, disabled }) {
  const ref = useRef(null);
  function insert(name) {
    const node = ref.current;
    const token = `{${name}}`;
    const start = node?.selectionStart ?? value.length;
    const end = node?.selectionEnd ?? value.length;
    onChange(value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => { node?.focus(); node?.setSelectionRange(start + token.length, start + token.length); });
  }
  return (
    <div className="nb-text">
      <textarea ref={ref} aria-label={label} value={value} maxLength={nearbyLimits.text} rows={2} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
      <div className="nb-text-foot">
        <div className="nb-vars">{nearbyVariables.map(([name, title]) => <button key={name} type="button" disabled={disabled} onClick={() => insert(name)} title={`{${name}}`}>{title}</button>)}</div>
        <small data-warn={value.length > nearbyLimits.text - 15 ? '' : undefined}>{value.length}/{nearbyLimits.text}</small>
      </div>
    </div>
  );
}

export function NearbyStudio({ shop, onChange }) {
  const initial = { ...defaultNearby(), ...(shop.nearby ?? {}) };
  const [draft, setDraft] = useState(initial);
  const [linkText, setLinkText] = useState('');
  const [persona, setPersona] = useState('nearUp');
  const today = (new Date().getDay() + 6) % 7 + 1;
  const [simDay, setSimDay] = useState(today);
  const [simTime, setSimTime] = useState(() => new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }).format(new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [locating, setLocating] = useState(false);
  const people = useMemo(() => personas(shop), [shop]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  const update = (patch) => { setSaved(false); setDraft((current) => ({ ...current, ...patch })); };
  const setScenario = (key, patch) => update({ scenarios: { ...draft.scenarios, [key]: { ...draft.scenarios[key], ...patch } } });
  const setWindow = (id, patch) => update({ windows: draft.windows.map((window) => window.id === id ? { ...window, ...patch } : window) });
  const setLocation = (id, patch) => update({ locations: draft.locations.map((location) => location.id === id ? { ...location, ...patch } : location) });
  const addLocation = (coords, label) => update({ locations: [...draft.locations, { id: uid('loc'), label: label ?? (draft.locations.length ? `Filiale ${draft.locations.length + 1}` : shop.name), ...coords }].slice(0, nearbyLimits.locations) });

  const simulation = useMemo(() => {
    const preview = { ...draft, enabled: true, locations: draft.locations.length ? draft.locations : [{ latitude: 0, longitude: 0 }] };
    try {
      return chooseNearby(preview, people.find((item) => item.id === persona).guest, simulatedDate(simDay, simTime), Intl.DateTimeFormat().resolvedOptions().timeZone);
    } catch {
      return null;
    }
  }, [draft, persona, simDay, simTime, people]);

  function locate() {
    setError('');
    if (!navigator.geolocation) { setError('Dieses Gerät kann seinen Standort nicht bestimmen. Füge einen Kartenlink ein.'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => { setLocating(false); addLocation({ latitude: Math.round(position.coords.latitude * 1e6) / 1e6, longitude: Math.round(position.coords.longitude * 1e6) / 1e6 }); },
      () => { setLocating(false); setError('Der Standort wurde nicht freigegeben. Füge stattdessen einen Kartenlink ein.'); },
      { enableHighAccuracy: true, timeout: 12_000 },
    );
  }

  function fromLink() {
    const coords = coordinatesFrom(linkText);
    if (!coords) { setError('In diesem Link stehen keine Koordinaten. Öffne den Ort in Google Maps, tippe auf „Teilen“ und kopiere den Link aus der Adresszeile.'); return; }
    setError('');
    addLocation(coords);
    setLinkText('');
  }

  async function save() {
    setError('');
    try {
      validateNearby(draft);
    } catch (err) {
      setError(err.message);
      return;
    }
    setBusy(true);
    try {
      const { shop: next } = await api(shopPath(shop.id) + '/nearby', { method: 'PUT', body: draft });
      onChange(next);
      setDraft({ ...defaultNearby(), ...next.nearby });
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="nb">
      <section className="panel nb-hero">
        <div className="nb-hero-copy">
          <span className="kicker"><BellRing size={14} />Nähe-Momente</span>
          <h2>Wer vorbeigeht, <em className="serif">kommt rein</em>.</h2>
          <p>Kommt ein Gast mit seiner Karte in Apple Wallet in die Nähe, erscheint auf seinem Sperrbildschirm ein Hinweis von dir. Persönlich, mit Namen und Rang, passend zur Situation und zur Uhrzeit.</p>
          <Toggle label="Nähe-Momente einschalten" description={draft.locations.length ? 'Gilt für alle Karten deines Shops.' : 'Lege zuerst einen Standort fest.'} checked={draft.enabled} onChange={(event) => update({ enabled: event.target.checked })} />
          <Field label={`Umkreis ${draft.radius} m`} hint="Apple Wallet entscheidet am Ende selbst, wann der Hinweis erscheint. Meist im Umkreis von einigen hundert Metern.">
            <input type="range" min={nearbyLimits.minRadius} max={nearbyLimits.maxRadius} step="50" value={draft.radius} onChange={(event) => update({ radius: Number(event.target.value) })} />
          </Field>
        </div>
        <RadarView radius={draft.radius} count={draft.locations.length} />
      </section>

      <div className="nb-grid">
        <div className="nb-main">
          <section className="panel">
            <div className="panel-heading"><span className="section-icon"><MapPin size={20} /></span><div><h2>Standorte</h2><p>Bis zu {nearbyLimits.locations} Adressen, zum Beispiel für Filialen.</p></div></div>
            {draft.locations.map((location) => (
              <div className="nb-location" key={location.id}>
                <input aria-label="Name des Standorts" value={location.label} maxLength={60} onChange={(event) => setLocation(location.id, { label: event.target.value })} />
                <input aria-label="Breitengrad" inputMode="decimal" value={location.latitude} onChange={(event) => setLocation(location.id, { latitude: event.target.value })} />
                <input aria-label="Längengrad" inputMode="decimal" value={location.longitude} onChange={(event) => setLocation(location.id, { longitude: event.target.value })} />
                <Button variant="subtle" className="icon-button" aria-label={`${location.label} entfernen`} onClick={() => update({ locations: draft.locations.filter((item) => item.id !== location.id) })}><Trash2 size={16} /></Button>
              </div>
            ))}
            {draft.locations.length < nearbyLimits.locations && (
              <div className="nb-add">
                <Button variant="outline" busy={locating} onClick={locate}><Crosshair size={16} />Ich bin gerade im Laden</Button>
                <div className="nb-link">
                  <input placeholder="Google-Maps-Link oder 52.52, 13.40" value={linkText} onChange={(event) => setLinkText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') fromLink(); }} />
                  <Button variant="secondary" onClick={fromLink} disabled={!linkText.trim()}><Link2 size={16} />Übernehmen</Button>
                </div>
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-heading"><span className="section-icon"><Radar size={20} /></span><div><h2>Situationen</h2><p>Rangvio wählt für jeden Gast automatisch den passenden Text. Von oben nach unten: der erste Treffer gewinnt.</p></div></div>
            <ol className="nb-scenarios">
              {scenarioOrder.map((key, index) => {
                const entry = draft.scenarios[key];
                return (
                  <li key={key} data-off={entry.on ? undefined : ''} data-active={simulation?.key === key ? '' : undefined}>
                    <div className="nb-scenario-head">
                      <span className="nb-rank">{index + 1}</span>
                      <div><strong>{scenarioInfo[key].label}</strong><small>{scenarioInfo[key].hint}</small></div>
                      {key !== 'default' && <input className="switch" type="checkbox" role="switch" aria-label={`${scenarioInfo[key].label} aktiv`} checked={entry.on} onChange={(event) => setScenario(key, { on: event.target.checked })} />}
                    </div>
                    {key === 'comeback' && entry.on && (
                      <label className="nb-inline">Ab <input type="number" min="7" max="365" value={draft.comebackDays} onChange={(event) => update({ comebackDays: Number(event.target.value) })} /> Tagen ohne Besuch</label>
                    )}
                    <TextWithVariables label={`Text für ${scenarioInfo[key].label}`} value={entry.text} disabled={!entry.on} onChange={(text) => setScenario(key, { text })} />
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="panel">
            <div className="panel-heading"><span className="section-icon"><Clock3 size={20} /></span><div><h2>Zeitfenster</h2><p>Aktionen zu bestimmten Zeiten schlagen alle Situationen. Rangvio tauscht den Text in den Wallets automatisch, sobald ein Fenster beginnt oder endet.</p></div></div>
            {draft.windows.map((window) => (
              <div className="nb-window" key={window.id} data-off={window.on ? undefined : ''} data-active={simulation?.key === 'window' && simulation.label === window.label ? '' : undefined}>
                <div className="nb-window-head">
                  <input aria-label="Name des Zeitfensters" value={window.label} maxLength={40} onChange={(event) => setWindow(window.id, { label: event.target.value })} />
                  <input className="switch" type="checkbox" role="switch" aria-label="Zeitfenster aktiv" checked={window.on} onChange={(event) => setWindow(window.id, { on: event.target.checked })} />
                  <Button variant="subtle" className="icon-button" aria-label="Zeitfenster entfernen" onClick={() => update({ windows: draft.windows.filter((item) => item.id !== window.id) })}><Trash2 size={16} /></Button>
                </div>
                <div className="nb-days" role="group" aria-label="Wochentage">
                  {weekdays.map((label, index) => {
                    const day = index + 1;
                    const on = window.days.includes(day);
                    return <button key={day} type="button" aria-pressed={on} onClick={() => setWindow(window.id, { days: on ? window.days.filter((item) => item !== day) : [...window.days, day].sort() })}>{label}</button>;
                  })}
                  <span className="nb-times"><input type="time" aria-label="Von" value={window.from} onChange={(event) => setWindow(window.id, { from: event.target.value })} />–<input type="time" aria-label="Bis" value={window.to} onChange={(event) => setWindow(window.id, { to: event.target.value })} /></span>
                </div>
                <TextWithVariables label={`Text für ${window.label}`} value={window.text} onChange={(text) => setWindow(window.id, { text })} />
              </div>
            ))}
            {draft.windows.length < nearbyLimits.windows && (
              <div className="panel-actions">
                <Button variant="outline" onClick={() => update({ windows: [...draft.windows, { id: uid('win'), label: 'Ruhige Stunde', days: [2, 3, 4], from: '14:00', to: '16:00', on: true, text: 'Gerade ruhig bei {shop}, {vorname}. Komm ohne Wartezeit vorbei.' }] })}><Plus size={16} />Zeitfenster hinzufügen</Button>
                {draft.windows.length === 0 && <Button variant="subtle" onClick={() => update({ windows: [{ id: uid('win'), label: 'Feierabend', days: [1, 2, 3, 4, 5], from: '17:00', to: '19:00', on: true, text: 'Feierabend, {vorname}? {shop} hat noch offen.' }] })}>Vorlage: Feierabend</Button>}
              </div>
            )}
          </section>
        </div>

        <aside className="nb-side">
          <div className="nb-sticky">
            <LockScreen shopName={shop.name} message={simulation} time={simTime} />
            <div className="nb-sim">
              <span className="kicker">Probelauf</span>
              <div className="nb-personas" role="radiogroup" aria-label="Beispielgast">
                {people.map((item) => <button key={item.id} type="button" role="radio" aria-checked={persona === item.id} onClick={() => setPersona(item.id)}>{item.label}</button>)}
              </div>
              <div className="nb-sim-time">
                <select aria-label="Wochentag" value={simDay} onChange={(event) => setSimDay(Number(event.target.value))}>{weekdays.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}</select>
                <input type="time" aria-label="Uhrzeit" value={simTime} onChange={(event) => setSimTime(event.target.value)} />
              </div>
              {simulation && <p className="nb-winner">Gewinnt: <strong>{simulation.label}</strong></p>}
            </div>
            <Notice>{error}</Notice>
            {saved && !dirty && <Notice tone="success">{draft.enabled ? 'Gespeichert. Die Wallet-Karten deiner Gäste werden gerade aktualisiert.' : 'Gespeichert. Nähe-Momente sind aus.'}</Notice>}
            <Button className="full large" onClick={save} busy={busy} disabled={!dirty}><Save size={17} />Nähe-Momente speichern</Button>
            <p className="fine">Funktioniert mit Karten in Apple Wallet, ganz ohne App und ohne dass Rangvio den Standort deiner Gäste kennt. Das iPhone prüft die Nähe selbst.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
