import React, { useEffect, useRef } from 'react';
import './card.css';

const scale = ['graphite', 'bronze', 'silver', 'gold', 'platinum', 'obsidian'];
const byName = [
  [/bronze|kupfer|copper/i, 'bronze'],
  [/silber|silver/i, 'silver'],
  [/gold/i, 'gold'],
  [/platin|diamant|diamond/i, 'platinum'],
  [/black|schwarz|obsidian|onyx|legende/i, 'obsidian'],
];

/** Wählt das Kartenmaterial aus der Position des Rangs. Bekannte Rangnamen (Gold, Silber …) gewinnen. */
export function materialFor(index, count, name = '') {
  for (const [pattern, material] of byName) if (pattern.test(name)) return material;
  if (count <= 1 || index <= 0) return 'graphite';
  const top = count <= 4 ? 3 : count === 5 ? 4 : 5;
  return scale[Math.max(1, Math.min(top, Math.round(index / (count - 1) * top)))];
}

export const materialNames = {
  graphite: 'Graphit', bronze: 'Bronze', silver: 'Silber', gold: 'Gold', platinum: 'Platin', obsidian: 'Obsidian',
};

function clamp(value) {
  return Math.max(-1, Math.min(1, value));
}

/** Neigt ein Element mit Zeiger oder Gerätelage. Setzt nur CSS-Variablen, kein Re-Render. */
export function useTilt(ref, enabled = true) {
  useEffect(() => {
    const node = ref.current;
    if (!node || !enabled || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    let x = 0;
    let y = 0;
    const paint = () => {
      frame = 0;
      node.style.setProperty('--rx', (-y * 9).toFixed(2) + 'deg');
      node.style.setProperty('--ry', (x * 11).toFixed(2) + 'deg');
      node.style.setProperty('--mx', ((x + 1) * 50).toFixed(1) + '%');
      node.style.setProperty('--my', ((y + 1) * 50).toFixed(1) + '%');
    };
    const set = (nextX, nextY, live = true) => {
      x = clamp(nextX);
      y = clamp(nextY);
      if (live) node.dataset.live = '';
      else delete node.dataset.live;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const move = (event) => {
      const box = node.getBoundingClientRect();
      set((event.clientX - box.left) / box.width * 2 - 1, (event.clientY - box.top) / box.height * 2 - 1);
    };
    const rest = () => {
      set(0, 0, false);
      requestAnimationFrame(() => ['--rx', '--ry', '--mx', '--my'].forEach((name) => node.style.removeProperty(name)));
    };
    const lean = (event) => {
      if (event.gamma === null || event.beta === null) return;
      set(event.gamma / 28, (event.beta - 42) / 28);
    };
    node.addEventListener('pointermove', move, { passive: true });
    node.addEventListener('pointerleave', rest);
    node.addEventListener('pointercancel', rest);
    const gyro = 'DeviceOrientationEvent' in window
      && typeof window.DeviceOrientationEvent.requestPermission !== 'function'
      && window.matchMedia('(pointer: coarse)').matches;
    if (gyro) window.addEventListener('deviceorientation', lean, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerleave', rest);
      node.removeEventListener('pointercancel', rest);
      if (gyro) window.removeEventListener('deviceorientation', lean);
    };
  }, [ref, enabled]);
}

export function Insignia({ tier = 0, size = 22 }) {
  const count = Math.max(1, Math.min(4, tier + 1));
  const height = 7 + count * 5;
  return (
    <svg className="lc-insignia" width={size} height={size * height / 22} viewBox={`0 0 22 ${height}`} fill="none" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <path key={index} d={`M3 ${height - 3 - index * 5} L11 ${height - 9 - index * 5} L19 ${height - 3 - index * 5}`}
          stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  );
}

export function Monogram({ name = '', className = '' }) {
  const letters = name.trim().split(/\s+/u).slice(0, 2).map((word) => word[0]).join('').toLocaleUpperCase('de-DE') || 'R';
  return <span className={'monogram ' + className} aria-hidden="true">{letters}</span>;
}

/**
 * Die Rangvio-Karte. Material, Glanz und Insignie ergeben sich aus dem Rang.
 * Größe folgt der Breite des Elternelements.
 */
/** Eigenes Logo eines Premium-Shops: als Folie, Prägung, Muster oder im Original. */
export function BrandLayer({ brand }) {
  if (!brand?.logoUrl) return null;
  const position = brand.style === 'pattern' ? 'full' : brand.position;
  return (
    <span className="lc-brand" data-style={brand.style} data-position={position}
      style={{ '--logo': `url("${brand.logoUrl}")`, '--logo-scale': brand.scale ?? 1 }} aria-hidden="true"><i /></span>
  );
}

export function LoyaltyCard({
  shop, rank, material = 'graphite', tier = 0, holder, meta, label = 'Rang', brand = null,
  interactive = true, className = '', children, ...rest
}) {
  const face = useRef(null);
  useTilt(face, interactive);
  return (
    <div className={'lc-scene ' + className} {...rest}>
      <div ref={face} className="lc" data-material={material}>
        <span className="lc-texture" aria-hidden="true" />
        <span className="lc-rings" aria-hidden="true" />
        <BrandLayer brand={brand} />
        <span className="lc-sheen" aria-hidden="true" />
        <div className="lc-top">
          <span className="lc-shop">{brand?.logoUrl && brand.corner !== false
            ? <span className="lc-brand-mark" style={{ '--logo': `url("${brand.logoUrl}")` }} aria-hidden="true" />
            : <Monogram name={shop} className="lc-monogram" />}<span>{shop}</span></span>
          <Insignia tier={tier} />
        </div>
        <div className="lc-rank">
          <span className="lc-label">{label}</span>
          <strong className={rank?.length > 11 ? 'lc-rank-long' : undefined}>{rank}</strong>
        </div>
        <div className="lc-bottom">
          <span className="lc-holder">{holder}</span>
          {meta && <span className="lc-meta">{meta}</span>}
        </div>
        {children}
      </div>
    </div>
  );
}

/** Der Stempel, der bei einer Buchung auf die Karte fällt. */
export function Stamp({ children, note }) {
  return (
    <span className="lc-stamp" role="status">
      <span className="lc-stamp-ring" aria-hidden="true" />
      <strong>{children}</strong>
      {note && <small>{note}</small>}
    </span>
  );
}
