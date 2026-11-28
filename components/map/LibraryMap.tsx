'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useId, useRef, useState } from 'react';
import styles from './LibraryMap.module.css';

export interface MapMarker {
  id: string;
  name: string;
  href: string;
  lat: number;
  lon: number;
  detail: string;
}

// EU-hosted, free, no API key (not OSM's public tile servers: PLAN.md §6).
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

/**
 * Supplementary map (PLAN.md §7: the list is the primary content).
 * - Nothing is loaded from the tile provider until the user asks for the map.
 * - Each marker is a real link to the library page (keyboard and screen reader).
 * - The canvas pans with the arrow keys and zooms with +/-; a skip link jumps past it.
 */
export function LibraryMap({ markers, label, single = false }: { markers: MapMarker[]; label: string; single?: boolean }) {
  const [shown, setShown] = useState(false);
  const [error, setError] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const regionId = useId();
  const afterId = 'depois-do-mapa';

  useEffect(() => {
    if (!shown || !containerRef.current) return;
    let map: import('maplibre-gl').Map | undefined;
    let cancelled = false;
    (async () => {
      try {
        const maplibregl = await import('maplibre-gl');
        if (cancelled || !containerRef.current) return;
        // Our own copy of the worker (scripts/copy-vendor.mjs): same origin, versioned.
        maplibregl.setWorkerUrl(`/vendor/maplibre-gl-worker.mjs?v=${maplibregl.getVersion()}`);
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const m0 = new maplibregl.Map({
          container: containerRef.current,
          style: STYLE_URL,
          center: single && markers[0] ? [markers[0].lon, markers[0].lat] : [-8.1, 39.6],
          zoom: single ? 12 : 5.6,
          attributionControl: { compact: false },
          cooperativeGestures: true,
          fadeDuration: reduce ? 0 : 300,
        });
        map = m0;
        m0.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        m0.getCanvas().setAttribute('aria-label', `${label}. Use as setas para deslocar o mapa e + ou − para aproximar.`);
        m0.getCanvas().setAttribute('role', 'img');
        m0.on('error', () => setError(true));

        for (const m of markers) {
          const a = document.createElement('a');
          a.href = m.href;
          a.className = styles.marker!;
          a.setAttribute('aria-label', `${m.name} (${m.detail})`);
          a.innerHTML = '<span aria-hidden="true"></span>';
          new maplibregl.Marker({ element: a, anchor: 'center' }).setLngLat([m.lon, m.lat]).addTo(m0);
        }
        if (!single) {
          const mainland = markers.filter((m) => m.lon > -10);
          if (mainland.length > 1) {
            const lons = mainland.map((m) => m.lon);
            const lats = mainland.map((m) => m.lat);
            m0.fitBounds(
              [
                [Math.min(...lons), Math.min(...lats)],
                [Math.max(...lons), Math.max(...lats)],
              ],
              { padding: 30, animate: false },
            );
          }
        }
      } catch {
        setError(true);
      }
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [shown, markers, label, single]);

  return (
    <section className={styles.wrap} aria-labelledby={`${regionId}-titulo`}>
      <h2 id={`${regionId}-titulo`} className={styles.title}>
        {single ? 'Localização' : 'Mapa'}
      </h2>
      {!shown ? (
        <>
          <p className={styles.note}>
            O mapa é um complemento da lista. Ao abri-lo, o navegador liga-se ao serviço OpenFreeMap (alojado na UE) para
            obter as imagens.
          </p>
          <button type="button" className="btn" aria-controls={regionId} aria-expanded={false} onClick={() => setShown(true)}>
            Mostrar o mapa
          </button>
        </>
      ) : (
        <>
          <a href={`#${afterId}`} className={styles.skip}>
            Saltar o mapa
          </a>
          {error && (
            <p role="alert" className={styles.error}>
              Não foi possível mostrar o mapa. A lista continua disponível.
            </p>
          )}
          <div id={regionId} ref={containerRef} className={`${styles.map} ${single ? styles.small : ''}`} />
          <button type="button" className="btn btn-link" aria-controls={regionId} aria-expanded onClick={() => setShown(false)}>
            Esconder o mapa
          </button>
        </>
      )}
      <span id={afterId} tabIndex={-1} />
    </section>
  );
}
