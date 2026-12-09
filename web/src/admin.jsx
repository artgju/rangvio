import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight, Check, CirclePlus, ExternalLink, LayoutGrid, Plus, Printer, QrCode,
  ScanLine, Settings2, ShieldCheck, SlidersHorizontal, Store, Trash2, UsersRound, X,
} from 'lucide-react';
import { api, registrationHref, registrationUrl, requestId, segment, shopPath } from './api.js';
import { Button, Chip, CopyField, DemoCardLink, Dialog, Field, Loading, Notice, QrImage, Toggle, newTab } from './ui.jsx';
import { Barber } from './barber.jsx';
import { Insignia } from './card.jsx';

const industries = [
  ['barber', 'Barbershop', 'Haarschnitt, Bart, Wäsche'],
  ['beauty', 'Beauty', 'Behandlung, Nägel, Pflege'],
  ['cafe', 'Café und Bäckerei', 'Kaffee, Frühstück, Kuchen'],
  ['restaurant', 'Restaurant', 'Hauptgericht, Mittag, Getränk'],
  ['fitness', 'Studio und Kurse', 'Kurs, Training, Shake'],
  ['retail', 'Einzelhandel', 'Einkauf, Service, Zubehör'],
];

const dayLabel = (day) => new Intl.DateTimeFormat('de-DE', { weekday: 'narrow' }).format(new Date(day + 'T12:00:00Z'));
const timeAgo = (value) => {
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60_000);
  if (minutes < 1) return 'gerade eben';
  if (minutes < 60) return `vor ${minutes} Min.`;
  if (minutes < 1440) return `vor ${Math.round(minutes / 60)} Std.`;
  return new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' }).format(new Date(value));
};
const number = (value) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 }).format(value);

function Insights({ shop }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    api(shopPath(shop.id) + '/insights', { signal: controller.signal })
      .then(({ insights }) => setData(insights))
      .catch((err) => { if (err.name !== 'AbortError') setError(err.message); });
    return () => controller.abort();
  }, [shop.id]);
  if (error) return <Notice>{error}</Notice>;
  if (!data) return <div className="kpis">{[0, 1, 2, 3].map((key) => <div key={key} className="kpi"><span>&nbsp;</span><strong className="qr-placeholder" style={{ height: 40, aspectRatio: 'auto', width: '60%' }} /></div>)}</div>;
  const peak = Math.max(1, ...data.daily.map((day) => day.visits));
  const most = Math.max(1, ...data.ranks.map((rank) => rank.members));
  return (
    <div className="insights">
      <div className="kpis">
        <div className="kpi"><span>Mitglieder</span><strong>{number(data.members)}</strong><small>Karten im Umlauf</small></div>
        <div className="kpi"><span>Besuche</span><strong>{number(data.visits30)}</strong><small>letzte 30 Tage</small></div>
        <div className="kpi"><span>Stammgäste</span><strong>{number(data.regulars30)}</strong><small>kamen in 30 Tagen</small></div>
        <div className="kpi hot"><span>Aufstiege</span><strong>{number(data.rankUps30)}</strong><small>letzte 30 Tage</small></div>
      </div>
      <div className="insight-grid">
        <section className="panel">
          <div className="panel-heading"><div><h2>Besuche</h2><p>Die letzten 14 Tage</p></div></div>
          <div className="bars" role="img" aria-label={'Besuche pro Tag: ' + data.daily.map((day) => day.visits).join(', ')}>
            {data.daily.map((day, index) => (
              <div className="bar" key={day.day}><span><i className={day.visits ? '' : 'zero'} style={{ height: `${Math.max(3, day.visits / peak * 100)}%`, animationDelay: `${index * 30}ms` }} title={`${day.visits} Besuche`} /></span><small>{dayLabel(day.day)}</small></div>
            ))}
          </div>
        </section>
        <section className="panel">
          <div className="panel-heading"><div><h2>Rangverteilung</h2><p>Wer steht wo?</p></div></div>
          <div className="ladder-stats">
            {[...data.ranks].map((rank, index) => ({ ...rank, index })).reverse().map((rank) => (
              <div className="ladder-stat" key={rank.id}>
                <Insignia tier={rank.index} size={18} />
                <div className="ladder-stat-bar"><i data-zero={rank.members ? undefined : ''} style={{ width: `${rank.members / most * 100}%` }} /><span>{rank.name}</span></div>
                <strong>{number(rank.members)}</strong>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section className="panel">
        <div className="panel-heading"><div><h2>Zuletzt gestempelt</h2><p>Live aus deinem Shop</p></div></div>
        {data.recent.length ? <ul className="feed">{data.recent.map((entry) => (
          <li key={entry.bookedAt + entry.name}>
            <span className="avatar" aria-hidden="true">{entry.name.trim().split(/\s+/u).slice(0, 2).map((word) => word[0]).join('').toLocaleUpperCase('de-DE')}</span>
            <span><strong>{entry.name}{entry.rankUp && <span className="up">↑ {entry.rankUp}</span>}</strong><small>{entry.services.join(' + ')} · {timeAgo(entry.bookedAt)}</small></span>
            <span className="points">+{number(entry.points)}</span>
          </li>
        ))}</ul> : <p className="fine">Noch keine Besuche. Der erste Stempel ist der schönste.</p>}
      </section>
    </div>
  );
}

function DashboardHeading({ shop, admin }) {
  return (
    <div className="workspace-heading">
      <span className="eyebrow">{admin ? 'Plattform' : 'Dein Shop'}</span>
      <h1>{shop ? shop.name : 'Shops'}</h1>
      {shop && <div className="shop-chips"><Chip tone={shop.tier === 'premium' ? 'blue' : 'neutral'}>{shop.tier === 'premium' ? 'Premium' : 'Standard'}</Chip><Chip tone={shop.active ? 'green' : 'neutral'}>{shop.active ? 'Aktiv' : 'Pausiert'}</Chip></div>}
    </div>
  );
}

function ShopCreate({ onClose, onCreated }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugChanged, setSlugChanged] = useState(false);
  function updateName(event) {
    const next = event.target.value;
    setName(next);
    if (!slugChanged) {
      const suggested = next.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFKD').replace(/[^a-z0-9 -]/g, '').trim().replace(/[ -]+/g, '-').slice(0, 60).replace(/^-|-$/g, '');
      setSlug(suggested);
    }
  }
  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const { shop } = await api('/shops', { method: 'POST', body: { ...fields, active: false } });
      onCreated(shop);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title="Shop anlegen" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <Notice>{error}</Notice>
        <Field label="Name des Shops"><input name="name" value={name} onChange={updateName} required maxLength={100} autoFocus /></Field>
        <Field label="Adresse der Registrierungsseite" hint="Der Teil nach /s/. Kleinbuchstaben, Zahlen und Bindestriche.">
          <input name="slug" value={slug} onChange={(event) => { setSlug(event.target.value); setSlugChanged(true); }} required minLength={3} maxLength={60} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" spellCheck="false" />
        </Field>
        <fieldset className="industry-picker">
          <legend>Branche</legend>
          {industries.map(([id, label, example]) => (
            <label key={id} className="industry-option">
              <input type="radio" name="industry" value={id} defaultChecked={id === 'barber'} />
              <span><strong>{label}</strong><small>{example}</small></span>
            </label>
          ))}
        </fieldset>
        <Field label="Paket"><select name="tier"><option value="standard">Standard</option><option value="premium">Premium</option></select></Field>
        <p className="fine">Der Shop startet mit der Vorlage seiner Branche. Du kannst ihn aktivieren, sobald alles eingerichtet ist.</p>
        <div className="dialog-actions"><Button variant="outline" onClick={onClose}>Abbrechen</Button><Button type="submit" busy={busy}><Plus size={18} />Shop anlegen</Button></div>
      </form>
    </Dialog>
  );
}

function PlatformControl({ active, onChange }) {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    setBusy(true);
    setError('');
    try {
      const { platformActive } = await api('/platform', { method: 'PATCH', body: { active: !active } });
      onChange(platformActive);
      setShow(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button variant="outline" onClick={() => { setError(''); setShow(true); }}><span className={active ? 'status-dot on' : 'status-dot'} />{active ? 'Plattform aktiv' : 'Plattform pausiert'}</Button>
      {show && <Dialog title={active ? 'Plattform pausieren?' : 'Plattform wieder freigeben?'} onClose={() => setShow(false)}>
        <p>{active ? 'Registrierung, Punktebuchung und Kartenservice werden für alle Shops pausiert.' : 'Aktive Shops können wieder Kunden registrieren, Besuche buchen und Karten ausstellen.'}</p>
        <Notice>{error}</Notice>
        <div className="dialog-actions"><Button variant="outline" onClick={() => setShow(false)}>Abbrechen</Button><Button variant={active ? 'danger' : 'primary'} busy={busy} onClick={save}>{active ? 'Plattform pausieren' : 'Plattform freigeben'}</Button></div>
      </Dialog>}
    </>
  );
}

function ShopSettings({ shop, onChange }) {
  const [name, setName] = useState(shop.name);
  const [tier, setTier] = useState(shop.tier);
  const [active, setActive] = useState(shop.active);
  const [selfManage, setSelfManage] = useState(shop.selfManage);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const dirty = name !== shop.name || tier !== shop.tier || active !== shop.active || selfManage !== shop.selfManage;
  function update(setter) {
    return (event) => { setter(event.target.type === 'checkbox' ? event.target.checked : event.target.value); setSaved(false); };
  }
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setSaved(false);
    setError('');
    try {
      const { shop: updated } = await api(shopPath(shop.id), { method: 'PATCH', body: { name, tier, active, selfManage } });
      setSelfManage(updated.selfManage);
      setName(updated.name);
      onChange(updated);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <div className="panel-heading"><span className="section-icon"><Settings2 size={21} /></span><div><h2>Shop-Einstellungen</h2><p>Paket, Verfügbarkeit und Rechte des Inhabers.</p></div></div>
      <form onSubmit={save} className="stack">
        <div className="row-fields">
          <Field label="Name des Shops"><input value={name} onChange={update(setName)} maxLength={100} required /></Field>
          <Field label="Paket"><select value={tier} onChange={(event) => {
            update(setTier)(event);
            if (event.target.value === 'standard') setSelfManage(false);
          }}><option value="standard">Standard</option><option value="premium">Premium</option></select></Field>
        </div>
        <Toggle label="Shop freigeben" description="Aktive Shops können Kunden registrieren und Besuche buchen." checked={active} onChange={update(setActive)} />
        <Toggle label="Inhaber darf Bonusregeln bearbeiten" description={tier === 'premium' ? 'Du kannst seine Einstellungen weiterhin pflegen.' : 'Verfügbar mit Premium.'} checked={selfManage} onChange={update(setSelfManage)} disabled={tier !== 'premium'} />
        <Notice>{error}</Notice>
        {saved && <Notice tone="success">Shop-Einstellungen gespeichert.</Notice>}
        <div className="panel-actions"><Button type="submit" busy={busy} disabled={!dirty}><Check size={17} />Speichern</Button></div>
      </form>
    </section>
  );
}

function RegistrationPoster({ shop }) {
  const href = registrationHref(shop.slug);
  const url = registrationUrl(shop.slug);
  return (
    <section className="panel qr-panel">
      <div className="panel-heading"><span className="section-icon"><QrCode size={21} /></span><div><h2>QR-Aufsteller</h2><p>Für Kasse, Tresen oder Wartebereich. Darüber holen sich Gäste ihre Karte.</p></div></div>
      <div className="qr-poster">
        <span>{shop.name}</span>
        <strong>Werde <em>Stammgast</em>.</strong>
        <QrImage value={url} label={'QR-Code zur Registrierung bei ' + shop.name} />
        <p>Kamera drauf. Karte holen. Bei jedem Besuch Punkte sammeln.</p>
      </div>
      <div className="poster-controls">
        {!shop.active && <Notice tone="info">Die Registrierung öffnet, sobald der Shop aktiv ist.</Notice>}
        {['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && <p className="fine">Dieser lokale QR-Code ist nur auf dem Gerät erreichbar, auf dem Rangvio läuft.</p>}
        <CopyField value={url} label="Registrierungslink" />
        <div className="panel-actions">
          <a href={href} {...newTab} className="button outline">Seite öffnen <ExternalLink size={16} /></a>
          <Button variant="outline" onClick={() => window.print()}><Printer size={17} />QR-Aufsteller drucken</Button>
        </div>
      </div>
    </section>
  );
}

function usePageUnsaved(dirty) {
  useEffect(() => {
    if (!dirty) return;
    const prevent = (event) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', prevent);
    return () => window.removeEventListener('beforeunload', prevent);
  }, [dirty]);
}

function ProgramEditor({ shop, editable, onChange, onDirty }) {
  const [services, setServices] = useState(shop.services);
  const [ranks, setRanks] = useState(shop.ranks);
  const [rankReplacements, setRankReplacements] = useState({});
  const [removal, setRemoval] = useState(null);
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const changed = JSON.stringify([services, ranks]) !== JSON.stringify([shop.services, shop.ranks]);
  useEffect(() => { onDirty(changed); return () => onDirty(false); }, [changed, onDirty]);
  function changeService(id, patch) {
    setSaved(false);
    setServices((items) => items.map((item) => item.id === id ? { ...item, ...patch } : item));
  }
  function changeRank(id, update) {
    setSaved(false);
    setRanks((items) => items.map((item) => item.id === id ? update(item) : item));
  }
  function addRank() {
    setSaved(false);
    setRanks((items) => [
      ...items.map((rank, index) => index === items.length - 1 ? { ...rank, pointsRequired: 10 } : rank),
      { id: requestId(), name: '', pointsRequired: null, expiryDays: null, discounts: {} },
    ]);
  }
  function changeDiscount(rankId, serviceId, value) {
    changeRank(rankId, (rank) => {
      const discounts = { ...rank.discounts };
      if (value === '') delete discounts[serviceId];
      else discounts[serviceId] = value;
      return { ...rank, discounts };
    });
  }
  function requestRemoval(kind, item, index) {
    const isRank = kind === 'rank';
    const needsReplacement = isRank && (
      shop.ranks.some((rank) => rank.id === item.id) || Object.values(rankReplacements).includes(item.id)
    );
    setRemoval({
      kind, id: item.id, name: item.name.trim() || (isRank ? 'Neuer Rang' : 'Neue Leistung'),
      replacement: needsReplacement ? (ranks[index - 1] ?? ranks[index + 1]).id : '',
    });
  }
  function removeEntry() {
    const { kind, id, replacement } = removal;
    const isRank = kind === 'rank';
    const items = isRank ? ranks : services;
    const index = items.findIndex((item) => item.id === id);
    const remaining = items.filter((item) => item.id !== id);
    if (!editable || index < 0 || !remaining.length) return;
    if (isRank) {
      if (replacement) {
        const mappings = { ...rankReplacements };
        for (const [source, target] of Object.entries(mappings)) {
          if (target === id) mappings[source] = replacement;
        }
        if (shop.ranks.some((rank) => rank.id === id)) mappings[id] = replacement;
        setRankReplacements(mappings);
      }
      setRanks(remaining.map((rank, position) => ({
        ...rank,
        pointsRequired: position === remaining.length - 1 ? null : rank.pointsRequired,
        expiryDays: position === 0 ? null : rank.expiryDays,
      })));
    } else {
      setServices(remaining);
      setRanks(ranks.map((rank) => {
        const discounts = { ...rank.discounts };
        delete discounts[id];
        return { ...rank, discounts };
      }));
    }
    setRemoval(null);
    setSaved(false);
    const next = remaining[Math.min(index, remaining.length - 1)];
    const focusId = remaining.length > 1 ? `program-remove-${kind}-${next.id}` : `program-add-${kind}`;
    requestAnimationFrame(() => document.getElementById(focusId)?.focus());
  }
  function resetDraft(program) {
    setServices(program.services);
    setRanks(program.ranks);
    setRankReplacements({});
    setRemoval(null);
    setConflict(false);
    setError('');
    setSaved(false);
  }
  async function reloadProgram() {
    setBusy(true);
    try {
      const { shops } = await api('/shops');
      const current = shops.find((entry) => entry.id === shop.id);
      if (!current) throw new Error('Der Shop ist für diesen Zugang nicht mehr verfügbar.');
      onChange(current);
      resetDraft(current);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function save(event) {
    event.preventDefault();
    if (!editable || busy || conflict || removal) return;
    setBusy(true);
    setSaved(false);
    setError('');
    try {
      const { shop: updated } = await api(shopPath(shop.id) + '/program', {
        method: 'PUT',
        body: {
          programRevision: shop.programRevision,
          rankReplacements,
          services: services.map((service) => ({ ...service, points: Number(service.points) })),
          ranks: ranks.map((rank, index) => ({
            ...rank,
            pointsRequired: index === ranks.length - 1 ? null : Number(rank.pointsRequired),
            expiryDays: !rank.expiryDays ? null : Number(rank.expiryDays),
            discounts: Object.fromEntries(Object.entries(rank.discounts).filter(([, value]) => Number(value) > 0).map(([id, value]) => [id, Number(value)])),
          })),
        },
      });
      onChange(updated);
      resetDraft(updated);
      setSaved(true);
    } catch (err) {
      setError(err.message);
      if (err.status === 409) setConflict(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
    <form className="stack program-form" onSubmit={save}>
      {!editable && <Notice tone="info">{shop.tier === 'premium' ? 'Dein Bonusprogramm ist hier zur Ansicht geöffnet.' : 'Dieser Shop nutzt ein Standardprogramm. Anpassungen sind mit Premium möglich.'}</Notice>}
      <fieldset className="program-fields stack" disabled={!editable || busy}>
        <section className="panel">
          <div className="panel-heading"><span className="section-icon"><SlidersHorizontal size={21} /></span><div><h2>Dienstleistungen und Punkte</h2><p>Lege fest, wie viele Punkte ein Besuch pro Leistung bringt.</p></div></div>
          <div className="service-rules">
            {services.map((service, index) => (
              <div className="service-rule" key={service.id}>
                <Field label={'Dienstleistung ' + (index + 1)}><input value={service.name} onChange={(event) => changeService(service.id, { name: event.target.value })} required maxLength={80} /></Field>
                <Field label="Punkte"><input type="number" min="0" max="100000" step="0.01" value={service.points} onChange={(event) => changeService(service.id, { points: event.target.value })} required /></Field>
                <label className="service-active"><input type="checkbox" checked={service.active} onChange={(event) => changeService(service.id, { active: event.target.checked })} />Aktiv</label>
                {editable && <Button id={'program-remove-service-' + service.id} variant="subtle" className="rule-delete" disabled={services.length === 1} aria-label={`Dienstleistung ${service.name || index + 1} löschen`} onClick={() => requestRemoval('service', service, index)}><Trash2 size={16} aria-hidden="true" />Löschen</Button>}
              </div>
            ))}
          </div>
          {editable && services.length === 1 && <p className="fine">Eine Dienstleistung muss im Programm bleiben.</p>}
          {editable && <Button id="program-add-service" variant="outline" disabled={services.length >= 40} onClick={() => { setSaved(false); setServices([...services, { id: requestId(), name: '', points: 1, active: true }]); }}><CirclePlus size={17} />Dienstleistung hinzufügen</Button>}
        </section>
        <section className="panel">
          <div className="panel-heading"><span className="section-icon"><Settings2 size={21} /></span><div><h2>Ränge und Vergünstigungen</h2><p>Beim Aufstieg beginnen die Punkte bei null. Läuft der Rang ab, fällt der Kunde eine Stufe zurück.</p></div></div>
          <div className="rank-rules">
            {ranks.map((rank, index) => (
              <section className="rank-rule" key={rank.id} aria-label={rank.name || 'Neuer Rang'}>
                <div className="rank-rule-heading">
                  <h3><span className="rank-count">{index + 1}</span>{rank.name || 'Neuer Rang'}</h3>
                  {editable && <Button id={'program-remove-rank-' + rank.id} variant="subtle" className="rule-delete" disabled={ranks.length === 1} aria-label={`Rang ${rank.name || index + 1} löschen`} onClick={() => requestRemoval('rank', rank, index)}><Trash2 size={16} aria-hidden="true" />Löschen</Button>}
                </div>
                <div className="rank-fields">
                  <Field label="Rangname"><input value={rank.name} onChange={(event) => changeRank(rank.id, (item) => ({ ...item, name: event.target.value }))} minLength={2} maxLength={60} required /></Field>
                  {index < ranks.length - 1 && <Field label="Punkte zum nächsten Rang"><input type="number" min="0.01" max="100000" step="0.01" value={rank.pointsRequired ?? ''} onChange={(event) => changeRank(rank.id, (item) => ({ ...item, pointsRequired: event.target.value }))} required /></Field>}
                  {index > 0 && <Field label="Gültigkeit in Tagen" hint="Leer lassen für unbegrenzt."><input type="number" min="1" max="3650" step="1" value={rank.expiryDays ?? ''} onChange={(event) => changeRank(rank.id, (item) => ({ ...item, expiryDays: event.target.value }))} /></Field>}
                </div>
                <div className="discounts"><strong>Rabatt je Leistung</strong><div className="discount-grid">
                  {services.filter((service) => service.active || Object.hasOwn(rank.discounts, service.id)).map((service) => (
                    <div className="discount-rule" key={service.id}>
                      <Field label={`${service.name || 'Neue Leistung'}${service.active ? '' : ' (inaktiv)'} (%)`}>
                        <input id={`discount-${rank.id}-${service.id}`} type="number" min="0" max="100" step="0.01" value={rank.discounts[service.id] ?? ''} placeholder="0" onChange={(event) => changeDiscount(rank.id, service.id, event.target.value)} />
                      </Field>
                      {editable && Object.hasOwn(rank.discounts, service.id) && <Button variant="subtle" className="discount-clear" aria-label={`Rabatt für ${service.name || 'neue Leistung'} im Rang ${rank.name || 'Neuer Rang'} löschen`} title="Rabatt löschen" onClick={() => {
                        document.getElementById(`discount-${rank.id}-${service.id}`)?.focus();
                        changeDiscount(rank.id, service.id, '');
                      }}><X size={16} aria-hidden="true" /></Button>}
                    </div>
                  ))}
                </div></div>
              </section>
            ))}
          </div>
          {editable && ranks.length === 1 && <p className="fine">Ein Rang muss im Programm bleiben.</p>}
          {editable && <Button id="program-add-rank" variant="outline" disabled={ranks.length >= 12} onClick={addRank}><CirclePlus size={17} />Rang hinzufügen</Button>}
        </section>
      </fieldset>
      {editable && <div className="panel save-panel"><Notice>{error}</Notice>{saved && <Notice tone="success">Bonusprogramm gespeichert.</Notice>}
        <div className="panel-actions"><span className="fine" role="status">{changed ? 'Ungespeicherte Änderungen' : 'Änderungen gelten für diesen Shop.'}</span>
          <div className="program-save-actions">
            {conflict ? <Button variant="outline" busy={busy} onClick={reloadProgram}>Entwurf verwerfen und neu laden</Button>
              : changed && <Button variant="outline" disabled={busy} onClick={() => resetDraft(shop)}>Änderungen verwerfen</Button>}
            <Button type="submit" busy={busy && !conflict} disabled={!changed || busy || conflict}><Check size={18} />Programm speichern</Button>
          </div>
        </div>
      </div>}
    </form>
    {removal && editable && <Dialog title={removal.kind === 'rank' ? 'Rang löschen?' : 'Dienstleistung löschen?'} onClose={() => setRemoval(null)}>
      <p><strong>{removal.name}</strong> wird beim Speichern aus dem Bonusprogramm entfernt.</p>
      {removal.replacement && <>
        <Field label="Ersatzrang für bestehende Karten"><select value={removal.replacement} onChange={(event) => setRemoval({ ...removal, replacement: event.target.value })}>
          {ranks.map((rank, index) => rank.id !== removal.id && <option key={rank.id} value={rank.id}>{rank.name || `Rang ${index + 1}`}</option>)}
        </select></Field>
        <p className="rank-transfer-info">Betroffene Karten wechseln in diesen Rang und starten dort mit null Punkten. Die Ranglaufzeit beginnt mit dem Speichern neu.</p>
      </>}
      {removal.kind === 'service' && <p>Damit entfallen auch die Rabatte auf diese Leistung. Frühere Buchungen bleiben erhalten.</p>}
      <div className="dialog-actions"><Button variant="outline" onClick={() => setRemoval(null)}>Abbrechen</Button><Button variant="danger" onClick={removeEntry}>Aus Programm entfernen</Button></div>
    </Dialog>}
    </>
  );
}

function StaffSettings({ shop, member, onChange, onClose }) {
  const [active, setActive] = useState(member.active !== false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const activeChanged = active !== (member.active !== false);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const body = {};
    if (activeChanged) body.active = active;
    if (password) body.password = password;
    try {
      const { user } = await api(shopPath(shop.id) + '/staff/' + segment(member.id), { method: 'PATCH', body });
      onChange(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title="Zugang bearbeiten" onClose={onClose}>
      <p>{member.email}</p>
      <form className="stack" onSubmit={save}>
        <Notice>{error}</Notice>
        <Toggle label="Zugang aktiv" description="Beim Sperren endet auch die aktuelle Anmeldung." checked={active} onChange={(event) => setActive(event.target.checked)} />
        <Field label="Neues Passwort" hint="Optional. Mindestens zwölf Zeichen."><input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} /></Field>
        <div className="dialog-actions"><Button variant="outline" onClick={onClose}>Abbrechen</Button><Button type="submit" busy={busy} disabled={!activeChanged && !password}>Speichern</Button></div>
      </form>
    </Dialog>
  );
}

function Team({ shop, admin, platformActive }) {
  const [users, setUsers] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState(null);
  const canManage = admin || (platformActive && shop.active);
  useEffect(() => {
    const controller = new AbortController();
    api(shopPath(shop.id) + '/staff', { signal: controller.signal })
      .then(({ users }) => setUsers(users))
      .catch((err) => { if (err.name !== 'AbortError') setError(err.message); });
    return () => controller.abort();
  }, [shop.id]);

  async function create(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setBusy(true);
    setSaved(false);
    setError('');
    try {
      const { user } = await api(shopPath(shop.id) + '/staff', { method: 'POST', body: fields });
      form.reset();
      setUsers((items) => [...items, user]);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="workspace-grid team-grid">
      <section className="panel">
        <div className="panel-heading"><span className="section-icon"><UsersRound size={21} /></span><div><h2>Shopzugänge</h2><p>Personen mit Zugriff auf diesen Shop.</p></div></div>
        {!users && !error && <Loading />}
        {users?.length === 0 && <p className="fine">Hier sind noch keine Zugänge angelegt.</p>}
        <ul className="team-list">{users?.map((user) => <li key={user.id}>
          <span className="avatar" aria-hidden="true">{user.email.slice(0, 1).toUpperCase()}</span>
          <span>{user.email}<small>{user.role === 'owner' ? 'Inhaber' : 'Team'}{user.active === false && ' · Gesperrt'}</small></span>
          {canManage && (admin || user.role === 'barber') && <Button variant="outline" className="icon-button" onClick={() => { setSaved(false); setEditing(user); }} aria-label={'Zugang bearbeiten: ' + user.email}><Settings2 size={18} /></Button>}
        </li>)}</ul>
      </section>
      <section className="panel">
        <div className="panel-heading"><span className="section-icon"><Plus size={21} /></span><div><h2>Zugang anlegen</h2><p>Gib die Zugangsdaten persönlich oder über einen sicheren Kanal weiter.</p></div></div>
        <form onSubmit={create} className="stack">
          <Notice>{error}</Notice>
          {saved && <Notice tone="success">Zugang angelegt.</Notice>}
          <Field label="E-Mail"><input name="email" type="email" autoComplete="off" maxLength={254} required /></Field>
          {admin ? <Field label="Rolle"><select name="role"><option value="barber">Team</option><option value="owner">Inhaber</option></select></Field> : <input type="hidden" name="role" value="barber" />}
          <Field label="Passwort" hint="Mindestens zwölf Zeichen."><input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></Field>
          {!canManage && <Notice tone="info">Zugänge können bearbeitet werden, sobald dein Shop verfügbar ist.</Notice>}
          <Button type="submit" busy={busy} disabled={!users || !canManage}><Plus size={17} />Zugang anlegen</Button>
        </form>
      </section>
      {editing && <StaffSettings shop={shop} member={editing} onClose={() => setEditing(null)} onChange={(account) => {
        setUsers((items) => items.map((item) => item.id === account.id ? account : item));
        setEditing(null);
      }} />}
    </div>
  );
}

const sections = [
  ['summary', 'Übersicht', LayoutGrid],
  ['program', 'Bonusprogramm', SlidersHorizontal],
  ['team', 'Team', UsersRound],
];

export function Management({ session, shops, onShopChange, onPlatformChange }) {
  const admin = session.user.role === 'admin';
  const [shopId, setShopId] = useState(null);
  const [tab, setTab] = useState('summary');
  const [creating, setCreating] = useState(false);
  const [dirty, setDirty] = useState(false);
  const shop = shops.find((item) => item.id === shopId) ?? shops[0];
  const editable = shop?.tier === 'premium' && (admin || (shop.selfManage && shop.active && session.platformActive));
  usePageUnsaved(dirty);

  function leave(action) {
    if (!dirty || window.confirm('Ungespeicherte Änderungen verwerfen?')) {
      setDirty(false);
      action();
    }
  }
  return (
    <div className="management">
      <aside className="sidebar">
        <div className="sidebar-title"><Store size={18} /><strong>{admin ? 'Shops' : 'Dein Shop'}</strong>{admin && <Button variant="subtle" className="icon-button" aria-label="Neuen Shop anlegen" onClick={() => leave(() => setCreating(true))}><Plus size={20} /></Button>}</div>
        <div className="sidebar-shops">
          {shops.map((item) => <button className="shop-item" type="button" key={item.id} aria-pressed={shop?.id === item.id} onClick={() => { if (shop?.id !== item.id) leave(() => { setShopId(item.id); setTab('summary'); }); }}>
            <span className="shop-glyph">{item.name.trim().slice(0, 1).toLocaleUpperCase('de-DE')}</span>
            <span><strong>{item.name}</strong><small>{item.tier === 'premium' ? 'Premium' : 'Standard'}</small></span>
            <span className={item.active ? 'status-dot on' : 'status-dot'} aria-label={item.active ? 'Aktiv' : 'Pausiert'} />
          </button>)}
        </div>
        {admin && <Button variant="outline" className="full new-shop" onClick={() => leave(() => setCreating(true))}><Plus size={17} />Neuer Shop</Button>}
      </aside>
      <main id="main" className="management-main">
        <div className="management-heading"><DashboardHeading shop={shop} admin={admin} />
          <div className="panel-actions">
            {session.demo && session.platformActive && shop?.active && <DemoCardLink slug={shop.slug} />}
            {admin && <PlatformControl active={session.platformActive} onChange={onPlatformChange} />}
          </div>
        </div>
        {!session.platformActive && <Notice tone="info">Die Plattform ist pausiert. Kunden- und Shopaktionen sind eingeschränkt.</Notice>}
        {shop ? (
          <>
            <nav className="mode-nav management-nav" aria-label="Shopverwaltung">
              {[...sections, ...(!admin ? [['visits', 'Am Tresen', ScanLine]] : [])].map(([id, label, Icon]) => (
                <button type="button" key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => { if (tab !== id) leave(() => setTab(id)); }}><Icon size={17} />{label}</button>
              ))}
            </nav>
            {tab === 'summary' && <Insights key={'insights-' + shop.id} shop={shop} />}
            {tab === 'summary' && <div className="workspace-grid">
              {admin ? <ShopSettings key={shop.id} shop={shop} onChange={onShopChange} /> : <section className="panel owner-about">
                <div className="panel-heading"><span className="section-icon"><ShieldCheck size={22} /></span><div><h2>Dein Bonusprogramm</h2><p>{editable ? 'Du kannst Regeln und Vorteile für deinen Shop anpassen.' : 'Du kannst die Regeln deines Shops jederzeit einsehen.'}</p></div></div>
                <Button variant="outline" onClick={() => setTab('program')}>Bonusprogramm öffnen <ArrowUpRight size={17} /></Button>
              </section>}
              <RegistrationPoster shop={shop} />
            </div>}
            {tab === 'program' && <ProgramEditor key={shop.id} shop={shop} editable={editable} onChange={onShopChange} onDirty={setDirty} />}
            {tab === 'team' && <Team key={shop.id} shop={shop} admin={admin} platformActive={session.platformActive} />}
            {tab === 'visits' && <Barber key={shop.id} shop={shop} platformActive={session.platformActive} demo={session.demo} embedded />}
          </>
        ) : <section className="panel empty-state"><span className="section-icon"><Store size={23} /></span><h2>{admin ? 'Dein erster Shop' : 'Kein Shop zugewiesen'}</h2><p>{admin ? 'Lege einen Shop an, um seine Treuekarte und Zugänge einzurichten.' : 'Wende dich an die Plattformverwaltung.'}</p>{admin && <Button onClick={() => setCreating(true)}><Plus size={17} />Shop anlegen</Button>}</section>}
        {creating && <ShopCreate onClose={() => setCreating(false)} onCreated={(created) => { onShopChange(created); setShopId(created.id); setTab('summary'); setCreating(false); }} />}
      </main>
    </div>
  );
}
