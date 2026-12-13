import { createHash } from 'node:crypto';

/** Premium-Kartendesign: eigenes Logo als Prägung, Folie, Muster oder im Original. */
export const brandStyles = ['foil', 'emboss', 'pattern', 'original'];
export const brandPositions = ['center', 'right', 'full'];
export const maxLogoBytes = 600 * 1024;

const fail = (message) => { const error = new Error(message); error.invalid = true; throw error; };

function decodeLogo(value) {
  const match = /^data:(image\/(?:png|webp));base64,([A-Za-z0-9+/]+={0,2})$/u.exec(value ?? '');
  if (!match) fail('Lade dein Logo als PNG oder WebP hoch.');
  const bytes = Buffer.from(match[2], 'base64');
  if (bytes.length > maxLogoBytes) fail('Das Logo ist zu groß. Bitte höchstens 600 KB.');
  const png = bytes.length > 24 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp = bytes.length > 16 && bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP';
  if ((match[1] === 'image/png' && !png) || (match[1] === 'image/webp' && !webp)) fail('Die Bilddatei ist beschädigt oder kein PNG/WebP.');
  return { type: match[1], bytes };
}

/** Prüft Einstellungen und optional ein neues Logo. logo: null entfernt es, undefined behält es. */
export function validateBrand(input, before = {}) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const style = source.style ?? before.style ?? 'foil';
  if (!brandStyles.includes(style)) fail('Wähle eine Logo-Wirkung.');
  const position = source.position ?? before.position ?? 'center';
  if (!brandPositions.includes(position)) fail('Wähle eine Logo-Position.');
  const scale = Math.round(Number(source.scale ?? before.scale ?? 1) * 100) / 100;
  if (!Number.isFinite(scale) || scale < 0.4 || scale > 1.6) fail('Die Logogröße liegt zwischen 40 und 160 %.');
  const corner = source.corner === undefined ? before.corner !== false : source.corner !== false;
  let logo = before.logo ?? null;
  if (source.logo === null) logo = null;
  else if (source.logo !== undefined) {
    const { type, bytes } = decodeLogo(source.logo);
    logo = { type, data: bytes.toString('base64'), hash: createHash('sha256').update(bytes).digest('hex').slice(0, 16) };
  }
  return { style, position, scale, corner, logo };
}

/** Was Karte und Editor vom Kartendesign sehen. Ohne Premium oder Logo: null. */
export function viewBrand(shop) {
  const brand = shop.brand ?? {};
  if (shop.tier !== 'premium' || !brand.logo) return null;
  const extension = brand.logo.type === 'image/webp' ? 'webp' : 'png';
  return {
    logoUrl: `/api/public/brand/${shop.id}/${brand.logo.hash}.${extension}`,
    style: brand.style, position: brand.position, scale: brand.scale, corner: brand.corner !== false,
  };
}
