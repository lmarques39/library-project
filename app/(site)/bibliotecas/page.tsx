import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { listLibrariesByDistrict, type LibrarySummary } from '@/lib/data';
import {
  DirectoryList,
  FilterableDirectory,
  type DirectoryEntry,
  type DirectoryGroup,
} from '@/components/directory/FilterableDirectory';
import { LibraryMap, type MapMarker } from '@/components/map/LibraryMap';
import { pageMeta } from '@/lib/seo';
import styles from '@/components/directory/Directory.module.css';

export const metadata: Metadata = pageMeta({
  title: 'Bibliotecas',
  description: 'As bibliotecas municipais do catálogo, por distrito e região autónoma, com mapa, morada e horário.',
  path: '/bibliotecas',
});

const fmt = new Intl.NumberFormat('pt-PT');

function renderLibrary(l: LibrarySummary) {
  return (
    <div className={styles.entry}>
      <Link href={l.href} className={styles.entryLink}>
        {l.library.name}
      </Link>
      <span className={styles.entryMeta}>
        {fmt.format(l.holdings)} exemplares · {fmt.format(l.pdfs)} PDF
      </span>
    </div>
  );
}

export default async function LibrariesPage() {
  const byDistrict = await listLibrariesByDistrict();
  const groups: DirectoryGroup[] = byDistrict.map(({ district, libraries }) => ({
    id: `distrito-${district.code}`,
    heading: district.name,
    entries: libraries.map<DirectoryEntry>((l) => ({
      id: l.library.id,
      text: `${l.library.name} ${l.municipality.name} ${district.name}`,
      node: renderLibrary(l),
    })),
  }));
  const markers: MapMarker[] = byDistrict.flatMap(({ libraries }) =>
    libraries.map((l) => ({
      id: l.library.id,
      name: l.library.name,
      href: l.href,
      lat: l.library.lat,
      lon: l.library.lon,
      detail: `${l.pdfs} PDF`,
    })),
  );
  const total = markers.length;

  return (
    <div className="container">
      <h1>Bibliotecas</h1>
      <p className="prose page-intro">
        {total} bibliotecas municipais, agrupadas por distrito e região autónoma.
      </p>
      <LibraryMap markers={markers} label={`Mapa com ${total} bibliotecas municipais`} />
      <Suspense fallback={<DirectoryList groups={groups} indexLabel="Distritos e regiões" />}>
        <FilterableDirectory
          label="Filtrar bibliotecas"
          hint="Escreva o nome do município ou do distrito."
          noun={['biblioteca', 'bibliotecas']}
          groups={groups}
          indexLabel="Distritos e regiões"
        />
      </Suspense>
    </div>
  );
}
