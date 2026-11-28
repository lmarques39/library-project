'use client';

import { useId, useState } from 'react';
import styles from './CopyField.module.css';

/** Read-only text with a copy button; the result is announced politely. */
export function CopyField({ label, value, multiline = false }: { label: string; value: string; multiline?: boolean }) {
  const id = useId();
  const [status, setStatus] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('Copiado.');
    } catch {
      setStatus('Não foi possível copiar. Selecione o texto e copie manualmente.');
    }
    window.setTimeout(() => setStatus(''), 4000);
  };
  return (
    <div className={styles.field}>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className={styles.row}>
        {multiline ? (
          <textarea id={id} className={`input ${styles.text}`} readOnly value={value} rows={3} />
        ) : (
          <input id={id} className={`input ${styles.text}`} readOnly value={value} />
        )}
        <button type="button" className="btn" onClick={copy}>
          Copiar<span className="visually-hidden"> {label.toLowerCase()}</span>
        </button>
      </div>
      <p role="status" className={styles.status}>
        {status}
      </p>
    </div>
  );
}
