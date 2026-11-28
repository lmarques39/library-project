import type { Access } from '@/lib/schemas';
import { ACCESS_LABELS } from '@/lib/labels';
import styles from './AccessBadge.module.css';

// Status is never conveyed by colour alone: icon + text + badge shape differ.
const ICONS: Record<Access, React.ReactNode> = {
  pdf: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  local: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  unavailable: <path d="M7 7l10 10M17 7L7 17" />,
};

export function AccessBadge({ access, className }: { access: Access; className?: string }) {
  return (
    <span className={`${styles.badge} ${styles[access]} ${className ?? ''}`}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false" className={styles.icon}>
        {ICONS[access]}
      </svg>
      {ACCESS_LABELS[access]}
    </span>
  );
}
