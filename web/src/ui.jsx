import React, { useEffect, useId, useState } from 'react';
import QRCode from 'qrcode';
import { AlertCircle, CheckCircle2, Copy, ExternalLink, LoaderCircle, X } from 'lucide-react';
import { api, demoCustomerHref } from './api.js';
import { PREVIEW, link } from './nav.js';

/** Öffnet Links im Betrieb in einem neuen Tab, in der Vorschau in derselben Ansicht. */
export const newTab = PREVIEW ? {} : { target: '_blank', rel: 'noreferrer' };

export function DemoCardLink({ slug }) {
  return <a className="button outline" href={demoCustomerHref(slug)} {...newTab}>Kundenansicht öffnen <ExternalLink size={16} aria-hidden="true" /></a>;
}

export function Brand({ href = PREVIEW ? link('/') : import.meta.env.BASE_URL }) {
  return (
    <a className="brand" href={href} aria-label="Rangvio Startseite">
      <img src={`${import.meta.env.BASE_URL}rangvio.svg`} alt="" width="38" height="38" />
      <span>rangvio<span className="brand-point">.</span></span>
    </a>
  );
}

export function ProductCredit({ design = false }) {
  return <small className="product-credit">{design ? 'Design und Entwicklung von ' : 'Entwickelt von '}<strong>Vuvu Digitals</strong></small>;
}

export function Notice({ children, tone = 'error' }) {
  if (!children) return null;
  const Icon = tone === 'success' ? CheckCircle2 : AlertCircle;
  return (
    <div className={'notice ' + tone} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

export function Loading({ label = 'Wird geladen …' }) {
  return <div className="loading" role="status"><LoaderCircle size={18} aria-hidden="true" />{label}</div>;
}

export function Button({ children, variant = 'primary', busy = false, disabled, className = '', ...props }) {
  return (
    <button type="button" {...props} className={`button ${variant} ${className}`} disabled={disabled || busy}>
      {busy && <LoaderCircle className="spin" size={16} aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Field({ label, hint, children }) {
  const hintId = useId();
  return (
    <label className="field">
      <span>{label}</span>
      {React.cloneElement(children, hint ? { 'aria-describedby': hintId } : {})}
      {hint && <small id={hintId}>{hint}</small>}
    </label>
  );
}

export function Chip({ children, tone = 'neutral' }) {
  return <span className={'chip ' + tone}>{children}</span>;
}

export function Toggle({ label, description, checked, onChange, disabled = false }) {
  return (
    <label className="toggle-row">
      <span><strong>{label}</strong>{description && <small>{description}</small>}</span>
      <input className="switch" type="checkbox" role="switch" checked={checked} onChange={onChange} disabled={disabled} />
    </label>
  );
}

export function QrImage({ value, label, className = '' }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let active = true;
    setData(null);
    if (value) {
      QRCode.toDataURL(value, { width: 400, margin: 4, errorCorrectionLevel: 'M' })
        .then((src) => { if (active) setData({ value, src }); })
        .catch(() => {});
    }
    return () => { active = false; };
  }, [value]);
  if (!data || data.value !== value) {
    return <div className={'qr-placeholder ' + className} aria-hidden="true" />;
  }
  return <img className={'qr ' + className} src={data.src} alt={label} />;
}

export function CopyField({ value, label }) {
  const [feedback, setFeedback] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback('Kopiert');
    } catch {
      setFeedback('Markiere den Text und kopiere ihn.');
    }
  }
  return (
    <div className="copy-area">
      <div className="copy-field">
        <input aria-label={label} readOnly value={value} onFocus={(event) => event.target.select()} />
        <Button variant="secondary" aria-label={label + ' kopieren'} onClick={copy}><Copy size={16} />Kopieren</Button>
      </div>
      {feedback && <small role="status">{feedback}</small>}
    </div>
  );
}

export function Footer() {
  const [links, setLinks] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    api('/site', { signal: controller.signal }).then(setLinks).catch(() => {});
    return () => controller.abort();
  }, []);
  return (
    <footer className="page-footer">
      <div className="footer-identity"><Brand /><ProductCredit /></div>
      <nav aria-label="Rechtliche Hinweise">
        {links.privacyUrl && <a href={links.privacyUrl} rel="noreferrer">Datenschutz</a>}
        {links.imprintUrl && <a href={links.imprintUrl} rel="noreferrer">Impressum</a>}
      </nav>
    </footer>
  );
}

export function Dialog({ title, children, onClose }) {
  const headingId = useId();
  const [dialog, setDialog] = useState(null);
  useEffect(() => {
    if (dialog && !dialog.open) dialog.showModal();
  }, [dialog]);
  return (
    <dialog ref={setDialog} aria-labelledby={headingId} onCancel={onClose} className="dialog">
      <div className="dialog-head">
        <h2 id={headingId}>{title}</h2>
        <Button variant="subtle" className="icon-button" aria-label="Schließen" onClick={onClose}><X size={20} /></Button>
      </div>
      {children}
    </dialog>
  );
}
