// Generates the fictional Phase 1 catalogue into data/*.json.
//
// Authors, titles and dates are real public-domain Portuguese literature.
// Municipality and district names are real; their codes are ILLUSTRATIVE (not
// official INE/CAOP codes). Libraries, publishers, editions, holdings,
// addresses and contacts are FICTIONAL. Contacts use the reserved example.org
// domain and no phone numbers, so nothing points at a real service.
//
// Deterministic: the same seed always produces the same files.
// Run with `npm run data:generate`.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// ---------- seeded PRNG (mulberry32) ----------
let seed = 20261127;
function rand() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (min, max) => min + Math.floor(rand() * (max - min + 1));
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const chance = (p) => rand() < p;
function weightedPick(items, weightOf) {
  const total = items.reduce((s, i) => s + weightOf(i), 0);
  let r = rand() * total;
  for (const i of items) {
    r -= weightOf(i);
    if (r <= 0) return i;
  }
  return items[items.length - 1];
}

export function slugify(s) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

// ---------- districts & municipalities (real names, illustrative codes) ----------
const GEO = [
  ['01', 'Aveiro', [['Aveiro', 40.64, -8.65], ['Águeda', 40.57, -8.45], ['Ovar', 40.86, -8.63], ['Santa Maria da Feira', 40.93, -8.54], ['Ílhavo', 40.6, -8.67]]],
  ['02', 'Beja', [['Beja', 38.015, -7.865], ['Moura', 38.14, -7.45], ['Serpa', 37.94, -7.6], ['Odemira', 37.6, -8.64], ['Mértola', 37.64, -7.66]]],
  ['03', 'Braga', [['Braga', 41.55, -8.42], ['Guimarães', 41.44, -8.29], ['Barcelos', 41.53, -8.62], ['Vila Nova de Famalicão', 41.41, -8.52], ['Fafe', 41.45, -8.17]]],
  ['04', 'Bragança', [['Bragança', 41.81, -6.76], ['Mirandela', 41.49, -7.18], ['Miranda do Douro', 41.5, -6.27], ['Macedo de Cavaleiros', 41.54, -6.96]]],
  ['05', 'Castelo Branco', [['Castelo Branco', 39.82, -7.49], ['Covilhã', 40.28, -7.5], ['Fundão', 40.14, -7.5], ['Idanha-a-Nova', 39.92, -7.24]]],
  ['06', 'Coimbra', [['Coimbra', 40.21, -8.43], ['Figueira da Foz', 40.15, -8.86], ['Cantanhede', 40.35, -8.59], ['Lousã', 40.11, -8.25], ['Montemor-o-Velho', 40.17, -8.68]]],
  ['07', 'Évora', [['Évora', 38.57, -7.91], ['Estremoz', 38.84, -7.59], ['Montemor-o-Novo', 38.65, -8.22], ['Vila Viçosa', 38.78, -7.42], ['Reguengos de Monsaraz', 38.43, -7.53]]],
  ['08', 'Faro', [['Faro', 37.02, -7.93], ['Lagos', 37.1, -8.67], ['Tavira', 37.13, -7.65], ['Loulé', 37.14, -8.02], ['Portimão', 37.14, -8.54], ['Silves', 37.19, -8.44]]],
  ['09', 'Guarda', [['Guarda', 40.54, -7.27], ['Seia', 40.42, -7.7], ['Gouveia', 40.49, -7.59], ['Trancoso', 40.78, -7.35], ['Pinhel', 40.77, -7.06]]],
  ['10', 'Leiria', [['Leiria', 39.74, -8.81], ['Alcobaça', 39.55, -8.98], ['Caldas da Rainha', 39.4, -9.14], ['Pombal', 39.92, -8.63], ['Nazaré', 39.6, -9.07], ['Batalha', 39.66, -8.82]]],
  ['11', 'Lisboa', [['Lisboa', 38.72, -9.14], ['Sintra', 38.8, -9.38], ['Cascais', 38.7, -9.42], ['Oeiras', 38.69, -9.31], ['Loures', 38.83, -9.17], ['Torres Vedras', 39.09, -9.26], ['Mafra', 38.94, -9.33]]],
  ['12', 'Portalegre', [['Portalegre', 39.29, -7.43], ['Elvas', 38.88, -7.16], ['Marvão', 39.39, -7.38], ['Ponte de Sor', 39.25, -8.01]]],
  ['13', 'Porto', [['Porto', 41.15, -8.61], ['Vila Nova de Gaia', 41.13, -8.61], ['Matosinhos', 41.18, -8.69], ['Penafiel', 41.21, -8.28], ['Amarante', 41.27, -8.08], ['Póvoa de Varzim', 41.38, -8.76]]],
  ['14', 'Santarém', [['Santarém', 39.24, -8.69], ['Tomar', 39.6, -8.41], ['Abrantes', 39.46, -8.2], ['Torres Novas', 39.48, -8.54], ['Ourém', 39.65, -8.58]]],
  ['15', 'Setúbal', [['Setúbal', 38.52, -8.89], ['Almada', 38.68, -9.16], ['Barreiro', 38.66, -9.07], ['Sesimbra', 38.44, -9.1], ['Grândola', 38.18, -8.57], ['Sines', 37.96, -8.87]]],
  ['16', 'Viana do Castelo', [['Viana do Castelo', 41.69, -8.83], ['Ponte de Lima', 41.77, -8.58], ['Caminha', 41.87, -8.84], ['Arcos de Valdevez', 41.85, -8.42], ['Valença', 42.03, -8.64]]],
  ['17', 'Vila Real', [['Vila Real', 41.3, -7.74], ['Chaves', 41.74, -7.47], ['Peso da Régua', 41.16, -7.79], ['Montalegre', 41.82, -7.79]]],
  ['18', 'Viseu', [['Viseu', 40.66, -7.91], ['Lamego', 41.1, -7.81], ['Tondela', 40.52, -8.08], ['Mangualde', 40.6, -7.76], ['São Pedro do Sul', 40.76, -8.06]]],
  ['20', 'Região Autónoma dos Açores', [['Ponta Delgada', 37.74, -25.67], ['Angra do Heroísmo', 38.65, -27.22], ['Horta', 38.53, -28.63], ['Ribeira Grande', 37.82, -25.52]]],
  ['30', 'Região Autónoma da Madeira', [['Funchal', 32.65, -16.91], ['Machico', 32.72, -16.77], ['Câmara de Lobos', 32.65, -16.98], ['Santa Cruz', 32.69, -16.79], ['Porto Santo', 33.06, -16.34]]],
];

const districts = [];
const municipalities = [];
const libraries = [];
const BIG = new Set(['Lisboa', 'Porto', 'Coimbra', 'Braga', 'Évora', 'Faro', 'Funchal', 'Ponta Delgada', 'Aveiro', 'Viseu']);
const STREETS = ['Rua da Biblioteca', 'Largo do Município', 'Praça da República', 'Rua Direita', 'Avenida dos Livros', 'Rua das Letras', 'Largo da Feira'];
const HOURS = [
  'Segunda a sexta, 9h30–18h00; sábado, 10h00–13h00',
  'Terça a sábado, 10h00–19h00',
  'Segunda a sexta, 9h00–17h30',
  'Segunda a sexta, 10h00–18h00; sábado, 14h00–18h00',
];

for (const [code, name, munis] of GEO) {
  districts.push({ code, name });
  munis.forEach(([mName, lat, lon], i) => {
    const mCode = `${code}${String(i + 1).padStart(2, '0')}`;
    const slug = slugify(mName);
    municipalities.push({ code: mCode, name: mName, slug, districtId: code });
    libraries.push({
      id: `bm-${slug}`,
      name: `Biblioteca Municipal de ${mName}`,
      municipalityId: mCode,
      address: `${pick(STREETS)}, s/n, ${mName}`,
      lat: +(lat + (rand() - 0.5) * 0.01).toFixed(5),
      lon: +(lon + (rand() - 0.5) * 0.01).toFixed(5),
      hours: pick(HOURS),
      phone: null,
      email: `bm-${slug}@example.org`,
      website: `https://example.org/bibliotecas/${slug}`,
      weight: BIG.has(mName) ? 6 : int(1, 3),
    });
  });
}

// ---------- subjects (CDU) ----------
const subjects = [
  { id: 'poesia', label: 'Poesia', scheme: 'CDU', code: '821.134.3-1' },
  { id: 'teatro', label: 'Teatro', scheme: 'CDU', code: '821.134.3-2' },
  { id: 'romance', label: 'Romance e novela', scheme: 'CDU', code: '821.134.3-31' },
  { id: 'conto', label: 'Conto', scheme: 'CDU', code: '821.134.3-32' },
  { id: 'ensaio', label: 'Ensaio', scheme: 'CDU', code: '821.134.3-4' },
  { id: 'cronica', label: 'Crónica', scheme: 'CDU', code: '821.134.3-92' },
  { id: 'memorias', label: 'Memórias e correspondência', scheme: 'CDU', code: '821.134.3-94' },
  { id: 'historia', label: 'História de Portugal', scheme: 'CDU', code: '94(469)' },
  { id: 'viagens', label: 'Viagens', scheme: 'CDU', code: '910.4' },
  { id: 'religiao', label: 'Sermões e religião', scheme: 'CDU', code: '252' },
];

// ---------- authors & works (real, public domain) ----------
// [title, firstPublished, subjects, weight, opts?]
// opts.lang: original language (default 'pt'); opts.tr: translations {lang: title}
const AUTHORS = [
  ['camoes', 'Luís Vaz de Camões', 1524, 1580, 'Poeta', 'Poeta do Renascimento, autor da epopeia nacional Os Lusíadas e de uma vasta obra lírica.', [
    ['Os Lusíadas', 1572, ['poesia', 'historia'], 10, { tr: { en: 'The Lusiads', es: 'Los Lusíadas', fr: 'Les Lusiades', it: 'I Lusiadi' } }],
    ['Rimas', 1595, ['poesia'], 4],
    ['Auto de Filodemo', 1587, ['teatro'], 2],
    ['Auto dos Enfatriões', 1587, ['teatro'], 2],
    ['El-Rei Seleuco', 1645, ['teatro'], 1],
  ]],
  ['eca-de-queiros', 'José Maria de Eça de Queirós', 1845, 1900, 'Romancista', 'Romancista e diplomata, figura maior do realismo português.', [
    ['O Crime do Padre Amaro', 1875, ['romance'], 7, { tr: { en: 'The Sin of Father Amaro', fr: 'Le Crime du padre Amaro' } }],
    ['O Primo Basílio', 1878, ['romance'], 7, { tr: { en: 'Cousin Bazilio' } }],
    ['Os Maias', 1888, ['romance'], 9, { tr: { en: 'The Maias', fr: 'Les Maia' } }],
    ['A Relíquia', 1887, ['romance'], 5, { tr: { en: 'The Relic' } }],
    ['O Mandarim', 1880, ['romance'], 5, { tr: { en: 'The Mandarin', fr: 'Le Mandarin' } }],
    ['A Ilustre Casa de Ramires', 1900, ['romance'], 5, { tr: { en: 'The Illustrious House of Ramires' } }],
    ['A Cidade e as Serras', 1901, ['romance'], 6, { tr: { en: 'The City and the Mountains' } }],
    ['Contos', 1902, ['conto'], 4],
    ['A Correspondência de Fradique Mendes', 1900, ['romance', 'memorias'], 3],
    ['O Mistério da Estrada de Sintra', 1870, ['romance'], 3, { coauthor: 'ramalho-ortigao' }],
  ]],
  ['camilo-castelo-branco', 'Camilo Castelo Branco', 1825, 1890, 'Romancista', 'Autor de mais de uma centena de obras, mestre do romance passional.', [
    ['Amor de Perdição', 1862, ['romance'], 8, { tr: { en: 'Doomed Love' } }],
    ['A Queda dum Anjo', 1866, ['romance'], 5],
    ['Coração, Cabeça e Estômago', 1862, ['romance'], 4],
    ['Novelas do Minho', 1875, ['conto'], 4],
    ['Eusébio Macário', 1879, ['romance'], 3],
    ['A Brasileira de Prazins', 1882, ['romance'], 4],
    ['Memórias do Cárcere', 1862, ['memorias'], 3],
    ['Livro de Consolação', 1872, ['romance'], 2],
  ]],
  ['fernando-pessoa', 'Fernando Pessoa', 1888, 1935, 'Poeta', 'Poeta e escritor modernista, criador dos heterónimos Caeiro, Reis e Campos.', [
    ['Mensagem', 1934, ['poesia'], 8, { tr: { en: 'Message' } }],
    ['Livro do Desassossego', 1982, ['romance'], 7, { tr: { en: 'The Book of Disquiet', fr: "Le Livre de l'intranquillité", es: 'Libro del desasosiego' } }],
    ['Poemas de Alberto Caeiro', 1946, ['poesia'], 5],
    ['Odes de Ricardo Reis', 1946, ['poesia'], 4],
    ['Poesias de Álvaro de Campos', 1944, ['poesia'], 4],
    ['35 Sonnets', 1918, ['poesia'], 2, { lang: 'en' }],
    ['English Poems I–II', 1921, ['poesia'], 2, { lang: 'en' }],
    ['O Banqueiro Anarquista', 1922, ['conto'], 3],
  ]],
  ['julio-dinis', 'Júlio Dinis', 1839, 1871, 'Romancista', 'Médico e romancista portuense, retratou a vida rural do Norte.', [
    ['As Pupilas do Senhor Reitor', 1867, ['romance'], 7],
    ['A Morgadinha dos Canaviais', 1868, ['romance'], 5],
    ['Uma Família Inglesa', 1868, ['romance'], 4],
    ['Os Fidalgos da Casa Mourisca', 1871, ['romance'], 4],
    ['Serões da Província', 1870, ['conto'], 3],
  ]],
  ['florbela-espanca', 'Florbela Espanca', 1894, 1930, 'Poetisa', 'Poetisa alentejana, voz central do soneto português do século XX.', [
    ['Livro de Mágoas', 1919, ['poesia'], 5],
    ['Livro de Sóror Saudade', 1923, ['poesia'], 4],
    ['Charneca em Flor', 1931, ['poesia'], 5],
    ['As Máscaras do Destino', 1931, ['conto'], 3],
    ['O Dominó Preto', 1982, ['conto'], 2],
  ]],
  ['almeida-garrett', 'Almeida Garrett', 1799, 1854, 'Escritor e dramaturgo', 'Introdutor do Romantismo em Portugal e renovador do teatro nacional.', [
    ['Viagens na Minha Terra', 1846, ['romance', 'viagens'], 7],
    ['Frei Luís de Sousa', 1844, ['teatro'], 7],
    ['Folhas Caídas', 1853, ['poesia'], 5],
    ['Camões', 1825, ['poesia'], 3],
    ["O Arco de Sant'Ana", 1845, ['romance'], 3],
    ['Da Educação', 1829, ['ensaio'], 2],
  ]],
  ['alexandre-herculano', 'Alexandre Herculano', 1810, 1877, 'Historiador e romancista', 'Historiador e romancista, fundador do romance histórico português.', [
    ['Eurico, o Presbítero', 1844, ['romance'], 6],
    ['O Monge de Cister', 1848, ['romance'], 4],
    ['Lendas e Narrativas', 1851, ['conto'], 5],
    ['O Bobo', 1878, ['romance'], 3],
    ['História de Portugal', 1846, ['historia'], 4],
  ]],
  ['antero-de-quental', 'Antero de Quental', 1842, 1891, 'Poeta', 'Poeta e pensador açoriano, figura da Geração de 70.', [
    ['Sonetos', 1886, ['poesia'], 5],
    ['Odes Modernas', 1865, ['poesia'], 3],
    ['Primaveras Românticas', 1872, ['poesia'], 2],
    ['Causas da Decadência dos Povos Peninsulares', 1871, ['ensaio', 'historia'], 3],
  ]],
  ['cesario-verde', 'Cesário Verde', 1855, 1886, 'Poeta', 'Poeta da cidade de Lisboa, precursor da poesia moderna.', [
    ['O Livro de Cesário Verde', 1887, ['poesia'], 5],
  ]],
  ['gil-vicente', 'Gil Vicente', 1465, 1536, 'Dramaturgo', 'Pai do teatro português, autor de autos e farsas para a corte.', [
    ['Auto da Barca do Inferno', 1517, ['teatro'], 8],
    ['Auto da Índia', 1509, ['teatro'], 4],
    ['Farsa de Inês Pereira', 1523, ['teatro'], 5],
    ['Auto da Lusitânia', 1532, ['teatro'], 3],
    ['Auto de la Sibila Casandra', 1513, ['teatro'], 2, { lang: 'es' }],
    ['Auto da Alma', 1518, ['teatro', 'religiao'], 3],
  ]],
  ['antonio-vieira', 'Padre António Vieira', 1608, 1697, 'Orador e missionário', 'Jesuíta, orador e missionário, um dos mestres da prosa barroca.', [
    ['Sermão de Santo António aos Peixes', 1654, ['religiao'], 6],
    ['Sermão da Sexagésima', 1655, ['religiao'], 5],
    ['Sermões', 1679, ['religiao'], 5],
    ['História do Futuro', 1718, ['religiao', 'historia'], 3],
    // Old editions keep the pre-1945 spelling "Acção" (see oldTitle).
    ['Sermão de Ação de Graças', 1688, ['religiao'], 2, { oldTitle: 'Sermão de Acção de Graças' }],
  ]],
  ['fernao-lopes', 'Fernão Lopes', 1380, 1460, 'Cronista', 'Guarda-mor da Torre do Tombo e primeiro grande cronista do reino.', [
    ['Crónica de D. João I', 1644, ['historia'], 4],
    ['Crónica de D. Pedro I', 1735, ['historia'], 3],
    ['Crónica de D. Fernando', 1816, ['historia'], 3],
  ]],
  ['fernao-mendes-pinto', 'Fernão Mendes Pinto', 1510, 1583, 'Viajante e escritor', 'Aventureiro e viajante no Oriente, autor da Peregrinação.', [
    ['Peregrinação', 1614, ['viagens'], 6, { tr: { en: 'The Travels of Mendes Pinto' } }],
  ]],
  ['bocage', 'Manuel Maria Barbosa du Bocage', 1765, 1805, 'Poeta', 'Poeta setubalense, mestre do soneto e da sátira.', [
    ['Rimas', 1791, ['poesia'], 4],
  ]],
  ['ramalho-ortigao', 'Ramalho Ortigão', 1836, 1915, 'Escritor e cronista', 'Cronista da Geração de 70, coautor de As Farpas.', [
    ['As Farpas', 1871, ['cronica'], 4],
    ['As Praias de Portugal', 1876, ['viagens'], 3],
    ['A Holanda', 1883, ['viagens'], 2],
  ]],
  ['guerra-junqueiro', 'Guerra Junqueiro', 1850, 1923, 'Poeta', 'Poeta satírico e republicano de Freixo de Espada à Cinta.', [
    ['A Velhice do Padre Eterno', 1885, ['poesia'], 3],
    ['Os Simples', 1892, ['poesia'], 3],
    ['Pátria', 1896, ['poesia'], 3],
  ]],
  ['antonio-nobre', 'António Nobre', 1867, 1900, 'Poeta', 'Poeta portuense, autor de Só, livro maior do saudosismo.', [
    ['Só', 1892, ['poesia'], 5],
  ]],
  ['camilo-pessanha', 'Camilo Pessanha', 1867, 1926, 'Poeta', 'Poeta simbolista que viveu em Macau, autor de Clepsidra.', [
    ['Clepsidra', 1920, ['poesia'], 4],
  ]],
  ['sa-carneiro', 'Mário de Sá-Carneiro', 1890, 1916, 'Poeta e ficcionista', 'Poeta e ficcionista do grupo de Orpheu.', [
    ['Dispersão', 1914, ['poesia'], 3],
    ['A Confissão de Lúcio', 1914, ['romance'], 4],
    ['Céu em Fogo', 1915, ['conto'], 3],
    ['Indícios de Oiro', 1937, ['poesia'], 2],
  ]],
  ['raul-brandao', 'Raul Brandão', 1867, 1930, 'Escritor', 'Escritor e jornalista, autor de Húmus e Os Pescadores.', [
    ['Húmus', 1917, ['romance'], 4],
    ['Os Pescadores', 1923, ['cronica', 'viagens'], 4],
    ['A Morte do Palhaço', 1896, ['conto'], 2],
  ]],
  ['fialho-de-almeida', 'Fialho de Almeida', 1857, 1911, 'Escritor', 'Contista e panfletário alentejano.', [
    ['Os Gatos', 1889, ['cronica'], 3],
    ['O País das Uvas', 1893, ['conto'], 3],
  ]],
  ['trindade-coelho', 'Trindade Coelho', 1861, 1908, 'Contista', 'Contista transmontano, autor de Os Meus Amores.', [
    ['Os Meus Amores', 1891, ['conto'], 4],
  ]],
  ['bernardim-ribeiro', 'Bernardim Ribeiro', 1482, 1552, 'Poeta e novelista', 'Autor da novela sentimental Menina e Moça.', [
    ['Menina e Moça', 1554, ['romance'], 4],
  ]],
  ['damiao-de-gois', 'Damião de Góis', 1502, 1574, 'Humanista e cronista', 'Humanista, cronista e guarda-mor da Torre do Tombo.', [
    ['Crónica do Felicíssimo Rei D. Manuel', 1566, ['historia'], 3],
    ['Urbis Olisiponis Descriptio', 1554, ['historia'], 2, { lang: 'la' }],
  ]],
  ['zurara', 'Gomes Eanes de Zurara', 1410, 1474, 'Cronista', 'Cronista da expansão portuguesa no século XV.', [
    ['Crónica da Tomada de Ceuta', 1644, ['historia'], 2],
    ['Crónica dos Feitos da Guiné', 1841, ['historia'], 3],
  ]],
  ['teofilo-braga', 'Teófilo Braga', 1843, 1924, 'Escritor e político', 'Historiador da literatura e presidente da República.', [
    ['Contos Tradicionais do Povo Português', 1883, ['conto'], 3],
    ['História da Literatura Portuguesa', 1870, ['ensaio'], 2],
  ]],
  ['oliveira-martins', 'Joaquim Pedro de Oliveira Martins', 1845, 1894, 'Historiador', 'Historiador e ensaísta da Geração de 70.', [
    ['História de Portugal', 1879, ['historia'], 4],
    ['História da Civilização Ibérica', 1879, ['historia', 'ensaio'], 3],
    ['Portugal Contemporâneo', 1881, ['historia'], 3],
  ]],
  ['abel-botelho', 'Abel Botelho', 1855, 1917, 'Romancista', 'Romancista naturalista, autor de O Barão de Lavos.', [
    ['O Barão de Lavos', 1891, ['romance'], 2],
  ]],
  ['rodrigues-lobo', 'Francisco Rodrigues Lobo', 1580, 1621, 'Escritor', 'Escritor de Leiria, autor de Corte na Aldeia.', [
    ['Corte na Aldeia', 1619, ['ensaio'], 3],
  ]],
  ['sa-de-miranda', 'Francisco de Sá de Miranda', 1481, 1558, 'Poeta', 'Introdutor do dolce stil nuovo e do soneto em Portugal.', [
    ['Poesias', 1595, ['poesia'], 3],
  ]],
  ['ana-placido', 'Ana Plácido', 1831, 1895, 'Escritora', 'Escritora portuense, autora de Luz Coada por Ferros.', [
    ['Luz Coada por Ferros', 1863, ['conto'], 2],
  ]],
  ['vaz-de-carvalho', 'Maria Amália Vaz de Carvalho', 1847, 1921, 'Escritora', 'Escritora e primeira mulher admitida na Academia das Ciências de Lisboa.', [
    ['Cartas a uma Noiva', 1891, ['memorias'], 2],
  ]],
];

// Fictional publishers.
const PUBLISHERS_PT = [
  ['Tipografia Lusitana', 'Lisboa'], ['Livraria do Mondego', 'Coimbra'], ['Edições Atlântico', 'Lisboa'],
  ['Imprensa Minerva', 'Porto'], ['Casa Editora Tágide', 'Lisboa'], ['Livraria Douro', 'Porto'],
  ['Oficina Tipográfica do Minho', 'Braga'], ['Editorial Gaivota', 'Lisboa'], ['Edições Sol Nascente', 'Porto'],
  ['Livraria Académica Ibérica', 'Coimbra'], ['Edições Planície', 'Évora'], ['Editora Ilha Verde', 'Ponta Delgada'],
];
const PUBLISHERS_FOREIGN = {
  en: [['Harbour Press', 'London'], ['Northgate Books', 'New York']],
  fr: [['Éditions du Quai', 'Paris']],
  es: [['Ediciones Meseta', 'Madrid']],
  it: [['Edizioni Laguna', 'Milano']],
  la: [['Tipografia Lusitana', 'Lisboa']],
};
const SUBTITLES = ['edição anotada', 'texto integral', 'edição crítica', 'edição escolar', 'com introdução e notas', 'edição comemorativa'];
const PAGES = { poesia: [60, 320], teatro: [60, 180], romance: [180, 620], conto: [120, 340], ensaio: [90, 420], cronica: [140, 480], memorias: [150, 400], historia: [220, 760], viagens: [180, 820], religiao: [40, 520] };

const persons = [];
const works = [];
const editions = [];
const items = [];

let wNum = 0;
for (const [pid, name, birthYear, deathYear, role, bio, workDefs] of AUTHORS) {
  persons.push({ id: pid, name, slug: slugify(name), birthYear, deathYear, bio, role });
  for (const [title, firstPublished, subj, weight, opts = {}] of workDefs) {
    wNum += 1;
    works.push({
      id: `w${String(wNum).padStart(3, '0')}`,
      title,
      originalLanguage: opts.lang ?? 'pt',
      firstPublished,
      subjects: subj,
      authorIds: opts.coauthor ? [pid, opts.coauthor] : [pid],
      _weight: weight,
      _opts: opts,
      _death: deathYear,
    });
  }
}

// ---------- ISBN ----------
// The ISBN started in 1970 (ISBN-10) and became 13 digits on 1 January 2007.
// Editions before 1972 (the earliest this catalogue assigns) have none. Each
// publisher has one fixed registrant and the country's group prefix (Portugal
// 972; English 0 or 1; French 2; Spanish 84; Italian 88). Title numbers come
// from a second PRNG, so the main random sequence (and the ids) stay stable.
let seed2 = 7391025;
function rand2() {
  seed2 |= 0;
  seed2 = (seed2 + 0x6d2b79f5) | 0;
  let t = Math.imul(seed2 ^ (seed2 >>> 15), 1 | seed2);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ISBN_GROUP = {
  'Harbour Press': '0', 'Northgate Books': '1', 'Éditions du Quai': '2', 'Ediciones Meseta': '84', 'Edizioni Laguna': '88',
};
const registrants = new Map();
const usedIsbn = new Set();
function registrantOf(publisher) {
  if (!registrants.has(publisher)) registrants.set(publisher, String(10 + registrants.size * 5).padStart(2, '0'));
  return registrants.get(publisher);
}
function isbn10Check(d9) {
  const sum = d9.split('').reduce((s, c, i) => s + Number(c) * (10 - i), 0);
  const c = (11 - (sum % 11)) % 11;
  return c === 10 ? 'X' : String(c);
}
function isbn13Check(d12) {
  const sum = d12.split('').reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0);
  return String((10 - (sum % 10)) % 10);
}
function makeIsbn(publisher, year) {
  const group = ISBN_GROUP[publisher] ?? '972';
  const reg = registrantOf(publisher);
  const titleLen = 7 - group.length;
  for (;;) {
    const title = String(Math.floor(rand2() * 10 ** titleLen)).padStart(titleLen, '0');
    const body = `${group}${reg}${title}`;
    const isbn = year >= 2007
      ? `978-${group}-${reg}-${title}-${isbn13Check(`978${body}`)}`
      : `${group}-${reg}-${title}-${isbn10Check(body)}`;
    if (!usedIsbn.has(isbn)) {
      usedIsbn.add(isbn);
      return isbn;
    }
  }
}

// Modern-sounding publisher names get a period-appropriate form before 1850.
const OLD_PUBLISHER = {
  'Edições Atlântico': 'Tipografia Atlântica',
  'Casa Editora Tágide': 'Tipografia Tágide',
  'Editorial Gaivota': 'Tipografia da Gaivota',
  'Edições Sol Nascente': 'Tipografia do Sol Nascente',
  'Edições Planície': 'Tipografia da Planície',
  'Editora Ilha Verde': 'Tipografia da Ilha Verde',
};

// Works with a free full text (public-domain source): used to keep rights consistent.
const FREE_WORKS = new Set(
  existsSync('data/free-texts.json') ? JSON.parse(readFileSync('data/free-texts.json', 'utf8')).map((f) => f.workId) : [],
);

const TARGET_EDITIONS = 1300;
const totalWeight = works.reduce((s, w) => s + w._weight, 0);
const perWeight = TARGET_EDITIONS / totalWeight;
let eNum = 0;
let iNum = 0;

for (const w of works) {
  const count = Math.max(1, Math.round(w._weight * perWeight * (0.75 + rand() * 0.5)));
  const workPD = w._death + 70 < 2026;
  for (let k = 0; k < count; k++) {
    eNum += 1;
    const earliest = Math.max(w.firstPublished, 1800);
    // Skew towards the 20th century, where most library holdings sit.
    const year = Math.min(2024, Math.round(earliest + Math.pow(rand(), 0.7) * (2024 - earliest)));
    const translations = w._opts.tr ? Object.entries(w._opts.tr) : [];
    let language = w.originalLanguage;
    let title = w.title;
    const translated = translations.length > 0 && year >= 1880 && chance(0.15);
    if (translated) {
      [language, title] = pick(translations);
    } else if (w._opts.oldTitle && year < 1945) {
      title = w._opts.oldTitle;
    }
    let [publisher, place] = language === 'pt' ? pick(PUBLISHERS_PT) : pick(PUBLISHERS_FOREIGN[language]);
    if (year < 1850 && OLD_PUBLISHER[publisher]) publisher = OLD_PUBLISHER[publisher];
    const rawSubtitle = chance(0.22) ? pick(SUBTITLES) : null; // drives the rights roll below, as before
    let subtitle = rawSubtitle;
    // No critical or commemorative editions before 1900; no Portuguese subtitle on a foreign-language edition.
    if (year < 1900 && (subtitle === 'edição crítica' || subtitle === 'edição comemorativa')) subtitle = null;
    if (language !== 'pt') subtitle = null;
    const [minP, maxP] = PAGES[w.subjects[0]];
    let rights = 'unknown';
    let accessRights = null;
    if (translated) rights = year > 1950 ? 'in_copyright' : 'unknown';
    else if (rawSubtitle === 'edição crítica' || rawSubtitle === 'com introdução e notas') rights = year > 1955 ? 'in_copyright' : 'public_domain';
    else if (workPD) {
      // 'orphan' only applies to works whose authors are NOT in the public domain
      // (life + 70 years). Every author here died more than 70 years ago, so a
      // modern edition of the text is public domain. The roll is kept, and
      // decides the access draw below as before, so the random sequence (and
      // every id) stays the same.
      accessRights = chance(0.06) ? 'orphan' : 'public_domain';
      rights = 'public_domain';
    }
    // Same rolls as before, in the same order (ids stay stable); the number itself comes from makeIsbn.
    const hasIsbn = year >= 1972 && chance(0.85);
    if (hasIsbn) int(0, 9999999);
    const edition = {
      id: eNum,
      workId: w.id,
      title,
      subtitle,
      slug: slugify(title),
      publisher,
      place,
      year,
      isbn: hasIsbn ? makeIsbn(publisher, year) : null,
      language,
      pages: int(minP, maxP),
    };
    editions.push(edition);

    const holdingCount = weightedPick([1, 2, 3, 4], (n) => [6, 3, 2, 1][n - 1]);
    const used = new Set();
    for (let h = 0; h < holdingCount; h++) {
      const lib = weightedPick(libraries, (l) => (used.has(l.id) ? 0 : l.weight));
      used.add(lib.id);
      iNum += 1;
      let access;
      if ((accessRights ?? rights) === 'public_domain') access = weightedPick(['pdf', 'local', 'unavailable'], (a) => ({ pdf: 6, local: 3, unavailable: 1 })[a]);
      else access = weightedPick(['local', 'unavailable'], (a) => ({ local: 7, unavailable: 3 })[a]);
      items.push({
        id: `i${String(iNum).padStart(5, '0')}`,
        editionId: eNum,
        libraryId: lib.id,
        accessUrl: access === 'pdf' ? `https://example.org/bibliotecas/${lib.id}/pdf/${eNum}.pdf` : null,
        format: 'PDF',
        sizeBytes: access === 'pdf' ? int(400_000, 48_000_000) : null,
        access,
        rights,
        checkedAt: `2026-${String(int(1, 10)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`,
      });
    }
  }
}

// Consistency guard: 'orphan' is only for works whose authors are NOT in the public
// domain, and a work with a free full text never carries it.
{
  const editionWork = new Map(editions.map((e) => [e.id, e.workId]));
  const workById = new Map(works.map((w) => [w.id, w]));
  for (const i of items) {
    if (i.rights !== 'orphan') continue;
    const w = workById.get(editionWork.get(i.editionId));
    if (FREE_WORKS.has(w.id) || w._death + 70 < 2026) throw new Error(`Orphan rights on a public-domain work: ${i.id} (${w.title})`);
  }
}

// ---------- popularity (FICTIONAL view counts for the "Mais vistos" shelf) ----------
// Phase 2 would count views server-side, aggregated, without cookies or
// personal data. Generated after everything else so earlier output is stable.
const workWeight = new Map(works.map((w) => [w.id, w._weight]));
function topViewed(scale) {
  const scored = editions
    .map((e) => ({ editionId: e.id, workId: e.workId, views: Math.round(workWeight.get(e.workId) * scale * (0.3 + rand() * 1.4)) }))
    .sort((a, b) => b.views - a.views);
  const seen = new Set();
  const top = [];
  for (const s of scored) {
    if (seen.has(s.workId)) continue; // one edition per work keeps the shelf varied
    seen.add(s.workId);
    top.push({ editionId: s.editionId, views: s.views });
    if (top.length === 10) break;
  }
  return top;
}
const popularity = [
  { period: 'semana', items: topViewed(40) },
  { period: 'mes', items: topViewed(170) },
];

// ---------- curated themes (/temas) ----------
const byTitle = (author, title) => works.find((w) => w.authorIds[0] === author && w.title === title)?.id;
const byAuthors = (...ids) => works.filter((w) => w.authorIds.some((a) => ids.includes(a))).map((w) => w.id);
const THEMES = [
  ['leituras-do-secundario', 'Leituras do secundário', 'As obras que acompanham gerações de estudantes, do auto vicentino ao modernismo.', [
    byTitle('gil-vicente', 'Auto da Barca do Inferno'), byTitle('gil-vicente', 'Farsa de Inês Pereira'), byTitle('camoes', 'Os Lusíadas'),
    byTitle('camoes', 'Rimas'), byTitle('antonio-vieira', 'Sermão de Santo António aos Peixes'), byTitle('almeida-garrett', 'Frei Luís de Sousa'),
    byTitle('almeida-garrett', 'Viagens na Minha Terra'), byTitle('camilo-castelo-branco', 'Amor de Perdição'), byTitle('eca-de-queiros', 'Os Maias'),
    byTitle('cesario-verde', 'O Livro de Cesário Verde'), byTitle('fernando-pessoa', 'Mensagem'),
  ]],
  ['geracao-de-70', 'Geração de 70', 'Os escritores que, a partir das Conferências do Casino, quiseram pôr Portugal a par da Europa.',
    byAuthors('eca-de-queiros', 'antero-de-quental', 'ramalho-ortigao', 'oliveira-martins', 'guerra-junqueiro', 'teofilo-braga')],
  ['vozes-femininas', 'Vozes femininas', 'Poesia, contos e cartas de escritoras portuguesas dos séculos XIX e XX.',
    byAuthors('florbela-espanca', 'ana-placido', 'vaz-de-carvalho')],
  ['modernismo-e-orpheu', 'Modernismo e Orpheu', 'Pessoa, Sá-Carneiro e os poetas que anunciaram o século XX.',
    byAuthors('fernando-pessoa', 'sa-carneiro', 'camilo-pessanha')],
  ['cronicas-do-reino', 'Crónicas do reino', 'Fernão Lopes, Zurara, Damião de Góis e a escrita da história de Portugal.',
    [...byAuthors('fernao-lopes', 'zurara', 'damiao-de-gois'), byTitle('alexandre-herculano', 'História de Portugal')]],
  ['viagens-e-descobertas', 'Viagens e descobertas', 'Do Oriente de Mendes Pinto às praias e às gentes do litoral português.', [
    byTitle('fernao-mendes-pinto', 'Peregrinação'), byTitle('almeida-garrett', 'Viagens na Minha Terra'), byTitle('zurara', 'Crónica dos Feitos da Guiné'),
    byTitle('ramalho-ortigao', 'As Praias de Portugal'), byTitle('ramalho-ortigao', 'A Holanda'), byTitle('raul-brandao', 'Os Pescadores'),
  ]],
  ['palcos-portugueses', 'Palcos portugueses', 'Autos, farsas e dramas: cinco séculos de teatro em português.',
    works.filter((w) => w.subjects.includes('teatro')).map((w) => w.id)],
];
const themes = THEMES.map(([id, title, description, ids], order) => {
  if (ids.some((x) => !x)) throw new Error(`Theme ${id} references an unknown work`);
  return { id, title, description, workIds: [...new Set(ids)], order };
});

const clean = (arr) => arr.map((o) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('_') && k !== 'weight')));

mkdirSync('data', { recursive: true });
const out = { districts, municipalities, libraries: clean(libraries), persons, subjects, works: clean(works), editions, items, popularity, themes };
for (const [name, value] of Object.entries(out)) {
  writeFileSync(`data/${name}.json`, JSON.stringify(value, null, 1) + '\n');
}
console.log(Object.entries(out).map(([k, v]) => `${k}: ${v.length}`).join(' · '));
