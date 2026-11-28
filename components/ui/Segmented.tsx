'use client';

import styles from './Segmented.module.css';

interface Props<T extends string> {
  name: string;
  legend: string;
  /** Visually hide the legend when a nearby heading already names the group. */
  hideLegend?: boolean;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** A segmented control made of native radio buttons (arrow keys, one tab stop). */
export function Segmented<T extends string>({ name, legend, hideLegend, options, value, onChange }: Props<T>) {
  return (
    <fieldset className={styles.group}>
      <legend className={hideLegend ? 'visually-hidden' : styles.legend}>{legend}</legend>
      <div className={styles.options}>
        {options.map((o) => (
          <label key={o.value} className={styles.option}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
