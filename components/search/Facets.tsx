'use client';

import { FACET_KEYS, FACET_LEGENDS, type FacetKey, type SearchResult } from '@/lib/search';
import styles from './Search.module.css';

interface Props {
  result: SearchResult;
  municipio: string;
  /** Prefix keeps ids unique (the panel is rendered once, but be safe). */
  idPrefix: string;
  onToggle: (key: FacetKey, value: string, checked: boolean) => void;
  onMunicipio: (value: string) => void;
}

const fmt = new Intl.NumberFormat('pt-PT');

/**
 * Native checkboxes in <fieldset>/<legend>. Results update live; focus stays
 * on the control the user changed (no focus jump, no context change).
 */
export function Facets({ result, municipio, idPrefix, onToggle, onMunicipio }: Props) {
  // Municipalities grouped by district, in district order.
  const groups = new Map<string, { label: string; options: typeof result.municipalities }>();
  for (const m of result.municipalities) {
    const g = groups.get(m.district) ?? { label: m.districtLabel, options: [] };
    g.options.push(m);
    groups.set(m.district, g);
  }
  const districtOrder = result.facets.distrito.map((d) => d.value);
  const orderedGroups = [...groups.entries()].sort((a, b) => districtOrder.indexOf(a[0]) - districtOrder.indexOf(b[0]));

  return (
    <div className={styles.facets}>
      {FACET_KEYS.map((key) => (
        <fieldset key={key} className={styles.facet}>
          <legend className={styles.legend}>{FACET_LEGENDS[key]}</legend>
          <ul role="list" className={styles.options}>
            {result.facets[key].map((opt) => {
              const id = `${idPrefix}-${key}-${opt.value}`;
              return (
                <li key={opt.value}>
                  <input
                    type="checkbox"
                    id={id}
                    name={key}
                    value={opt.value}
                    checked={opt.selected}
                    // Nothing to gain from an option with no results (it stays reachable once selected).
                    disabled={opt.count === 0 && !opt.selected}
                    onChange={(e) => onToggle(key, opt.value, e.currentTarget.checked)}
                  />
                  <label htmlFor={id} className={opt.count === 0 && !opt.selected ? styles.optionEmpty : undefined}>
                    {opt.label} <span className={styles.count}>({fmt.format(opt.count)})</span>
                  </label>
                </li>
              );
            })}
          </ul>
          {key === 'distrito' && (
            <div className={styles.municipio}>
              <label htmlFor={`${idPrefix}-municipio`} className="field-label">
                {FACET_LEGENDS.municipio}
              </label>
              <select
                id={`${idPrefix}-municipio`}
                className="select"
                value={municipio}
                onChange={(e) => onMunicipio(e.currentTarget.value)}
              >
                <option value="">Todos os municípios</option>
                {orderedGroups.map(([code, g]) => (
                  <optgroup key={code} label={g.label}>
                    {g.options.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label} ({fmt.format(m.count)})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          )}
        </fieldset>
      ))}
    </div>
  );
}
