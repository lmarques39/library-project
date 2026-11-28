'use client';

import { useRef } from 'react';
import styles from './Search.module.css';

interface Props {
  activeCount: number;
  total: string;
  children: React.ReactNode;
}

/**
 * Small screens: the filters live in a native modal <dialog> (focus is
 * contained, Esc closes, focus returns to the opener).
 */
export function FiltersDrawer({ activeCount, total, children }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  const close = () => dialogRef.current?.close();

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        className="btn"
        aria-haspopup="dialog"
        onClick={() => dialogRef.current?.showModal()}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
          <path d="M4 6h16M7 12h10M10 18h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        Filtros{activeCount > 0 && ` (${activeCount} ${activeCount === 1 ? 'ativo' : 'ativos'})`}
      </button>
      {/* Backdrop click closes; keyboard users have Esc and the buttons. */}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions */}
      <dialog
        ref={dialogRef}
        className={styles.drawer}
        aria-labelledby="filtros-dialogo-titulo"
        onClose={() => openerRef.current?.focus()}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        <div className={styles.drawerInner}>
          <div className={styles.drawerHead}>
            <h2 id="filtros-dialogo-titulo">Filtrar resultados</h2>
            <button type="button" className="btn" onClick={close}>
              Fechar<span className="visually-hidden"> filtros</span>
            </button>
          </div>
          <div className={styles.drawerBody}>{children}</div>
          <div className={styles.drawerFoot}>
            <button type="button" className="btn btn-primary" onClick={close}>
              Ver {total}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
