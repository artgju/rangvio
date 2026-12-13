import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crown, ImagePlus, RotateCcw, Sparkles, Trash2, Wand2 } from 'lucide-react';
import { api, shopPath } from './api.js';
import { Button, Field, Notice, Toggle } from './ui.jsx';
import { LoyaltyCard, materialNames } from './card.jsx';
import './studio.css';

const styles = [
  ['foil', 'Folie', 'Metallglanz, der beim Neigen wandert'],
  ['emboss', 'Prägung', 'Ins Material gedrückt, edel und leise'],
  ['pattern', 'Muster', 'Feines Raster über die ganze Karte'],
  ['original', 'Original', 'Dein Logo in seinen eigenen Farben'],
];
const positions = [['right', 'Rechts angeschnitten'], ['center', 'Mittig']];
const materials = ['graphite', 'bronze', 'silver', 'gold', 'platinum', 'obsidian'];
const maxDataUrl = 790_000;

/** Beispiel-Logo für die Premium-Vorschau. */
const sampleLogo = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><path d="M100 12 L184 60 V140 L100 188 L16 140 V60 Z" fill="none" stroke="#000" stroke-width="14"/><path d="M62 132 V68 h40 a22 22 0 0 1 0 44 H62 M100 112 L138 132" fill="none" stroke="#000" stroke-width="14" stroke-linejoin="round" stroke-linecap="round"/></svg>',
);

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => { resolve(image); URL.revokeObjectURL(url); };
    image.onerror = () => { reject(new Error('Diese Datei lässt sich nicht als Bild öffnen.')); URL.revokeObjectURL(url); };
    image.src = url;
  });
}

/**
 * Bereitet ein Logo vor: skaliert, entfernt auf Wunsch einen einfarbigen Hintergrund, schneidet leere Ränder ab
 * und liefert ein PNG. Alles passiert im Browser, es wird nur das fertige Bild gespeichert.
 */
async function prepareLogo(image, { removeBackground }) {
  for (const limit of [1024, 768, 512, 384]) {
    const ratio = Math.min(1, limit / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height));
    const width = Math.max(1, Math.round((image.naturalWidth || image.width || limit) * ratio));
    const height = Math.max(1, Math.round((image.naturalHeight || image.height || limit) * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height);
    const data = pixels.data;
    if (removeBackground) {
      const corners = [0, width - 1, (height - 1) * width, height * width - 1].map((index) => data.slice(index * 4, index * 4 + 3));
      const base = [0, 1, 2].map((channel) => corners.reduce((sum, color) => sum + color[channel], 0) / 4);
      for (let index = 0; index < data.length; index += 4) {
        const distance = Math.hypot(data[index] - base[0], data[index + 1] - base[1], data[index + 2] - base[2]);
        if (distance < 38) data[index + 3] = 0;
        else if (distance < 76) data[index + 3] = Math.min(data[index + 3], Math.round((distance - 38) / 38 * 255));
      }
    }
    let top = height, left = width, right = -1, bottom = -1;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (data[(y * width + x) * 4 + 3] > 10) {
          if (x < left) left = x;
          if (x > right) right = x;
          if (y < top) top = y;
          if (y > bottom) bottom = y;
        }
      }
    }
    if (right < 0) throw new Error('Nach dem Entfernen des Hintergrunds bleibt nichts übrig. Schalte „Hintergrund entfernen“ aus.');
    context.putImageData(pixels, 0, 0);
    const pad = Math.round(Math.max(right - left, bottom - top) * 0.04);
    const out = document.createElement('canvas');
    out.width = right - left + 1 + pad * 2;
    out.height = bottom - top + 1 + pad * 2;
    out.getContext('2d').drawImage(canvas, left, top, right - left + 1, bottom - top + 1, pad, pad, right - left + 1, bottom - top + 1);
    const url = out.toDataURL('image/png');
    if (url.length <= maxDataUrl) return url;
  }
  throw new Error('Das Logo ist zu detailreich. Versuch es mit einer einfacheren Datei.');
}

function hasOpaqueCorners(image) {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, 32, 32);
  const { data } = context.getImageData(0, 0, 32, 32);
  return [0, 31, 992, 1023].every((index) => data[index * 4 + 3] > 240);
}

function Preview({ brand, shopName, material, setMaterial }) {
  return (
    <div className="bs-preview">
      <div className="bs-stage">
        <LoyaltyCard brand={brand} shop={shopName} rank={materialNames[material]} material={material} tier={materials.indexOf(material)} holder="Mika Weber" meta="Vorschau" />
      </div>
      <div className="bs-materials" role="radiogroup" aria-label="Material der Vorschau">
        {materials.map((name) => (
          <button key={name} type="button" role="radio" aria-checked={material === name} data-material={name} onClick={() => setMaterial(name)}>
            <i aria-hidden="true" />{materialNames[name]}
          </button>
        ))}
      </div>
      <p className="fine">Neige die Karte mit Maus oder Handy. Jeder Rang trägt dein Logo in seinem eigenen Material.</p>
    </div>
  );
}

export function BrandStudio({ shop, onChange }) {
  const premium = shop.tier === 'premium';
  const settings = shop.brandSettings ?? { style: 'foil', position: 'right', scale: 1, corner: true, hasLogo: false };
  const [draft, setDraft] = useState({ style: settings.style, position: settings.position, scale: settings.scale, corner: settings.corner, logo: undefined });
  const [source, setSource] = useState(null);
  const [removeBackground, setRemoveBackground] = useState(true);
  const [material, setMaterial] = useState('obsidian');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const input = useRef(null);

  useEffect(() => {
    if (!source) return;
    let cancelled = false;
    prepareLogo(source, { removeBackground }).then((logo) => { if (!cancelled) setDraft((current) => ({ ...current, logo })); })
      .catch((err) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
  }, [source, removeBackground]);

  const logoUrl = draft.logo === null ? null : draft.logo ?? shop.brand?.logoUrl ?? null;
  const preview = useMemo(() => ({
    logoUrl: premium ? logoUrl : sampleLogo, style: draft.style, position: draft.position, scale: draft.scale, corner: draft.corner,
  }), [premium, logoUrl, draft]);
  const dirty = draft.logo !== undefined || draft.style !== settings.style || draft.position !== settings.position
    || draft.scale !== settings.scale || draft.corner !== settings.corner;

  async function pick(file) {
    if (!file) return;
    setError('');
    setSaved(false);
    if (file.size > 12 * 1024 * 1024) { setError('Die Datei ist größer als 12 MB.'); return; }
    try {
      const image = await loadImage(file);
      setRemoveBackground(hasOpaqueCorners(image));
      setSource(image);
    } catch (err) {
      setError(err.message);
    }
  }

  async function save() {
    setBusy(true);
    setError('');
    try {
      const body = { style: draft.style, position: draft.position, scale: draft.scale, corner: draft.corner };
      if (draft.logo !== undefined) body.logo = draft.logo;
      const { shop: next } = await api(shopPath(shop.id) + '/brand', { method: 'PUT', body });
      onChange(next);
      setDraft((current) => ({ ...current, logo: undefined }));
      setSource(null);
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!premium) {
    return (
      <section className="panel bs-panel bs-locked">
        <div className="bs-grid">
          <div className="bs-controls">
            <span className="bs-badge"><Crown size={14} />Premium</span>
            <h2>Deine Marke, <em className="serif">geprägt</em> in jede Karte.</h2>
            <p className="fine">Mit Premium trägt jede Kundenkarte dein Logo: als Metallfolie, die beim Neigen schimmert, als stille Prägung oder als feines Muster. Und zwar in jedem Material, von Graphit bis Obsidian. Auch in Apple Wallet.</p>
            <ul className="bs-list"><li>Logo hochladen, Hintergrund wird automatisch entfernt</li><li>Vier Wirkungen, frei skalierbar</li><li>Logo statt Monogramm in der Kartenecke</li></ul>
            <p className="fine">Frag bei Rangvio nach dem Wechsel zu Premium.</p>
          </div>
          <Preview brand={preview} shopName={shop.name} material={material} setMaterial={setMaterial} />
        </div>
      </section>
    );
  }

  return (
    <section className="panel bs-panel">
      <div className="panel-heading"><span className="section-icon"><Sparkles size={21} /></span><div><h2>Kartendesign</h2><p>Dein Logo als hochwertiger Kartenhintergrund. Änderungen erscheinen sofort auf allen Karten und beim nächsten Abgleich in Apple Wallet.</p></div></div>
      <div className="bs-grid">
        <div className="bs-controls">
          <div className="bs-drop" data-has={logoUrl ? '' : undefined}
            onDragOver={(event) => { event.preventDefault(); event.currentTarget.dataset.over = ''; }}
            onDragLeave={(event) => { delete event.currentTarget.dataset.over; }}
            onDrop={(event) => { event.preventDefault(); delete event.currentTarget.dataset.over; pick(event.dataTransfer.files?.[0]); }}>
            {logoUrl ? <img src={logoUrl} alt="Dein Logo" /> : <ImagePlus size={28} aria-hidden="true" />}
            <div>
              <strong>{logoUrl ? 'Dein Logo' : 'Logo hier ablegen'}</strong>
              <small>PNG, SVG, JPG oder WebP. Am besten einfarbig auf hellem oder transparentem Grund.</small>
            </div>
            <div className="bs-drop-actions">
              <Button variant="outline" onClick={() => input.current?.click()}><ImagePlus size={16} />{logoUrl ? 'Anderes Logo' : 'Datei wählen'}</Button>
              {logoUrl && <Button variant="subtle" onClick={() => { setSource(null); setDraft((current) => ({ ...current, logo: null })); }}><Trash2 size={16} />Entfernen</Button>}
            </div>
            <input ref={input} type="file" accept="image/png,image/svg+xml,image/jpeg,image/webp" hidden onChange={(event) => { pick(event.target.files?.[0]); event.target.value = ''; }} />
          </div>
          {source && <Toggle label="Hintergrund entfernen" description="Macht die Fläche um dein Logo durchsichtig." checked={removeBackground} onChange={(event) => setRemoveBackground(event.target.checked)} />}

          <div className="bs-field">
            <span className="bs-label">Wirkung</span>
            <div className="bs-styles" role="radiogroup" aria-label="Wirkung des Logos">
              {styles.map(([id, label, hint]) => (
                <button key={id} type="button" role="radio" aria-checked={draft.style === id} onClick={() => setDraft({ ...draft, style: id })}>
                  <strong>{label}</strong><small>{hint}</small>
                </button>
              ))}
            </div>
          </div>
          {draft.style !== 'pattern' && (
            <div className="bs-field">
              <span className="bs-label">Position</span>
              <div className="segmented" role="radiogroup" aria-label="Position des Logos">
                {positions.map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={draft.position === id} onClick={() => setDraft({ ...draft, position: id })}>{label}</button>)}
              </div>
            </div>
          )}
          <Field label={`Größe ${Math.round(draft.scale * 100)} %`}>
            <input type="range" min="0.4" max="1.6" step="0.05" value={draft.scale} onChange={(event) => setDraft({ ...draft, scale: Number(event.target.value) })} />
          </Field>
          <Toggle label="Logo in der Kartenecke" description="Ersetzt das Monogramm oben links." checked={draft.corner} onChange={(event) => setDraft({ ...draft, corner: event.target.checked })} />
          <Notice>{error}</Notice>
          {saved && !dirty && <Notice tone="success">Gespeichert. Alle Karten tragen jetzt das neue Design.</Notice>}
          <div className="panel-actions">
            <Button onClick={save} busy={busy} disabled={!dirty}><Wand2 size={16} />Design speichern</Button>
            {dirty && <Button variant="subtle" onClick={() => { setSource(null); setDraft({ style: settings.style, position: settings.position, scale: settings.scale, corner: settings.corner, logo: undefined }); }}><RotateCcw size={16} />Verwerfen</Button>}
          </div>
        </div>
        <Preview brand={logoUrl ? preview : null} shopName={shop.name} material={material} setMaterial={setMaterial} />
      </div>
    </section>
  );
}
