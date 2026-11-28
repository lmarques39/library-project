# Biblioteca Geral da Tuga

Catálogo nacional **fictício** dos livros em PDF das bibliotecas municipais portuguesas, desenvolvido como
projeto da UC00507 «Conceber páginas web dinâmicas» (IEFP). Permite pesquisar obras, autores, bibliotecas e
temas, ver cada livro (com capa e exemplares por biblioteca), descarregar o texto integral das obras em
domínio público e gerir o catálogo num CMS (`/admin`). A edição do catálogo (obras, autores, edições, temas, bibliotecas…) é só para administradores; os bibliotecários gerem apenas as existências e os PDF da sua biblioteca.

Os dados são de demonstração: autores e títulos reais; municípios reais com códigos **ilustrativos**;
editoras, exemplares, contactos (`example.org`) e visualizações **fictícios**.

Documentos: [PLAN.md](PLAN.md) (plano e decisões) · [SECURITY.md](SECURITY.md) (segurança e como comunicar uma vulnerabilidade).

## Tecnologias

| Área | Tecnologia (versão em `package.json`) |
|---|---|
| Framework | Next.js 16.4 (App Router, páginas estáticas ISR) |
| UI | React 19.3, TypeScript 6, Sass |
| CMS e base de dados | Payload CMS 3.94 (`@payloadcms/next`, `@payloadcms/ui`) + SQLite (`@payloadcms/db-sqlite`), com migrações (`push: false`); em produção, Turso (libSQL) |
| Alojamento | Vercel (funções em Dublin, `dub1`) + Vercel Blob para PDFs e capas (`@payloadcms/storage-vercel-blob`) |
| Validação | Zod 4 (dados do seed e esquemas) |
| Mapa | MapLibre GL 6 + mosaicos OpenFreeMap (só carrega quando a pessoa pede o mapa) |
| Imagens | sharp (capas) |
| PDF | pdf-lib (PDFs de exemplo), Chromium via Playwright (PDFs de texto integral) |
| Tipos de letra | Atkinson Hyperlegible Next e Source Serif 4 (`@fontsource`, servidos localmente) |
| Testes | Playwright 1.65 + `@axe-core/playwright` 4.14 |
| Qualidade | ESLint 9 com `eslint-config-next` e `eslint-plugin-jsx-a11y` (modo estrito), `tsc` |
| Outros | GraphQL (dependência do Payload), `tsx`, `cross-env`, `server-only` |

## Arquitetura

- **Dois layouts de raiz:** `app/(site)/` (site público, `lang="pt-PT"`, tema claro/escuro) e `app/(payload)/`
  (administração e API REST do Payload em `/admin` e `/api`). Cada um tem o seu `<html>`.
- **Dados:** `data/*.json` (obras, pessoas, edições, exemplares, bibliotecas, municípios, temas, capas, textos livres,
  ligações de compra). Gerados por `npm run data:generate` (determinístico) ou curados à mão.
- **Seed:** `scripts/seed.ts` valida os JSON com Zod e carrega-os para o Payload; gera um PDF de exemplo por
  exemplar descarregável, anexa os PDFs de texto integral e as capas.
- **Migrações:** em `migrations/`; a BD nunca usa *push* automático. Depois de alterar `cms/collections.ts`:
  `npm run payload -- migrate:create <nome>`, `npm run payload -- migrate`, `npm run generate:types`.
- **Acesso a dados:** `lib/data.ts` é o único ponto de acesso do site (Payload Local API → tipos de domínio);
  `lib/search.ts` e `lib/suggest.ts` implementam a pesquisa, as facetas e as sugestões.
- **Descarregamentos:** `app/(site)/descarregar/[item]` só serve PDFs de obras em domínio público, com estado
  «Disponível em PDF» e ficheiro presente.

## Acessibilidade

Objetivo: **WCAG 2.1 nível AA**, nos temas claro e escuro (contraste verificado nos dois), navegação por teclado,
*skip link*, `lang="pt-PT"`, estrutura semântica, texto alternativo nas capas e PDFs etiquetados. Os testes
`tests/e2e/a11y.spec.ts` e os restantes executam o axe-core em ambos os temas e exigem 0 violações.
Declaração em `/acessibilidade`.

## Segurança (resumo)

CSP estrita no site (sem estilos *inline*, sem scripts de terceiros), HSTS em produção, `nosniff`, `frame-ancestors 'none'`,
política de palavras-passe, verificação de ficheiros carregados (*magic bytes*), bloqueio de contas após tentativas falhadas,
CORS/CSRF e API anónima fechada. Detalhes e contacto: [SECURITY.md](SECURITY.md).

## PDFs de texto integral e capas

**Textos integrais** (`data/free-texts.json`, 51 obras). Só obras em domínio público (em Portugal, 70 anos após a morte do
autor). Fontes: [Project Gutenberg](https://www.gutenberg.org) (licença do Project Gutenberg incluída no PDF) e
[Wikisource em português](https://pt.wikisource.org) (transcrições sob CC BY-SA 4.0). Cada PDF tem página de rosto com a fonte,
é A5, etiquetado e com marcadores. Os PDFs ficam em `media/free-texts/` (não versionado) e o texto de origem é guardado em
cache em `media/free-texts/.src/`.

```bash
npm run texts:search                 # procura candidatos na Wikisource
npm run texts:build                  # gera só os PDFs em falta (devagar de propósito, 2,5 s entre pedidos)
npm run texts:build -- w001 w002     # volta a gerar estas obras, a partir da cache
npm run texts:build -- --all         # volta a gerar todas, a partir da cache
```

**Capas** (`data/covers.json`, 17 obras). Imagens da [Wikimedia Commons](https://commons.wikimedia.org) em domínio público ou
CC0 / CC BY / CC BY-SA; o script recusa outras licenças. Cada capa regista licença, crédito, fonte e texto alternativo; o
crédito aparece na página do livro e, nas obras com PDF, na página de rosto do PDF.

```bash
npm run covers:fetch                 # descarrega as capas para media/covers/
npm run db:reset                     # recarrega a BD com as capas e os PDFs
```

## Começar

Requisitos: Node.js recente (compatível com Next 16) e npm.

```bash
npm install
npm run setup                    # cria .env (segredo e palavras-passe aleatórios), corre as migrações e o seed
npx playwright install chromium  # uma vez, para os testes e para os PDFs
npm run dev                      # http://localhost:3000  ·  CMS: http://localhost:3000/admin
```

- `.env` é criado por `scripts/setup-env.mjs` (nunca é sobrescrito nem impresso). Em alternativa, copie `.env.example`
  para `.env` e preencha as chaves: `PAYLOAD_SECRET`, `DATABASE_URI`, `SITE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`,
  `LIBRARIAN_EMAIL`, `LIBRARIAN_PASSWORD`. As credenciais do CMS ficam só no `.env` local.
- `npm run db:reset` apaga a BD local, migra e volta a fazer o seed (use-o depois de alterar `data/*.json` ou os PDFs).
- Para obter os PDFs e capas: `npm run covers:fetch` e `npm run texts:build` (ver acima), depois `npm run db:reset`.
- Em produção defina `SITE_URL=https://…` antes de `npm run build` (HSTS, `upgrade-insecure-requests`, cookies `Secure`).

## Área da família (estante privada)

Uma estante só para a família, separada do catálogo público. Em `/estante` (ligação «Área da família» no rodapé) há pesquisa por título, autor ou assunto e filtros por autor, língua, assunto e década; cada livro tem página própria e PDF para descarregar, tudo só com sessão iniciada em `/entrar`.

- **Criar a conta da família:** em `/admin`, Users, Create New: um **nome de utilizador** (3 a 32 caracteres: letras, algarismos, `.`, `-` ou `_`; o email é opcional), palavra-passe (12 ou mais caracteres, sem conter o nome de utilizador) e o papel **Reader (family shelf only)**. O leitor entra em `/entrar` e **não** consegue abrir o `/admin`. Em alternativa, defina `READER_USERNAME` (ou `READER_EMAIL`) e `READER_PASSWORD` no `.env` e corra `npm run seed`.
- **Juntar vários livros de uma vez à Estante:** copie `shelf-import.example.json` para `shelf-import/livros.json` (pasta fora do git), indique o caminho de cada PDF e os dados do livro, e corra `npm run shelf:import -- shelf-import/livros.json`. Não é carregada nenhuma imagem de capa (poupa espaço no Blob): o site desenha uma capa com o título e o autor. Para a produção, carregue antes `.env.vercel-production` (`set -a; source .env.vercel-production; set +a`). Os livros que já existem (mesmo título) são ignorados.
- **Acrescentar livros:** em `/admin`, grupo **Shelf (private)**: Shelf PDFs e Shelf covers (carregar os ficheiros), depois Shelf books (título, autores, língua, assuntos…, ligando a capa e o PDF). Só o administrador escreve.
- **Em produção** os PDF vão do browser diretamente para o Vercel Blob (podem passar dos 4,5 MB). O limite total é `SHELF_STORAGE_LIMIT_MB` (850).
- **Localmente**, `npm run setup` (ou `node scripts/setup-env.mjs` num `.env` existente) acrescenta `READER_*` e `SEED_SHELF_DEMO=1`, e o seed cria dois livros de demonstração. Nunca defina `SEED_SHELF_DEMO` na produção.

## Deploy (Vercel + Turso + Vercel Blob)

Em produção o site corre na **Vercel**, a base de dados é a **Turso** (SQLite/libSQL alojado, Irlanda) e os PDFs e capas ficam no **Vercel Blob** (Dublin). Localmente nada muda: sem `DATABASE_AUTH_TOKEN` e `BLOB_READ_WRITE_TOKEN` usa-se o ficheiro SQLite e a pasta `media/`.

Porquê: as funções da Vercel não têm disco persistente (o SQLite local e `media/` não existiriam) e cada resposta está limitada a 4,5 MB. Por isso:

- **Downloads de PDF** — depois de verificar os direitos, `/descarregar/…` responde com um redirect 302 para o ficheiro no Blob (`?download=1`). Os nomes levam um sufixo aleatório, por isso os URLs não se adivinham.
- **Capas** — servidas sempre em `/media/capas/…` (o servidor lê do Blob ou do disco, com `Cache-Control: immutable` para a CDN as guardar); a CSP `img-src` já não inclui o Blob. Limite de 4 MB.
- **Uploads no /admin** passam pelo servidor (para verificar os bytes reais do ficheiro), o que na Vercel os limita a 4 MB. PDFs maiores entram pelo seed.
- `SITE_URL` é opcional na Vercel: sem ele usa-se o domínio de produção do projeto (`VERCEL_PROJECT_PRODUCTION_URL`). Nas *previews* o login no /admin não funciona (outra origem, CSRF) — é intencional.

Variáveis de ambiente (Production, na Vercel): `PAYLOAD_SECRET`, `DOWNLOAD_BUDGET_MB` (opcional), `DATABASE_URI` (`libsql://…`), `DATABASE_AUTH_TOKEN`, `BLOB_READ_WRITE_TOKEN` (criado ao ligar a store Blob). Na Vercel o site recusa arrancar sem um `DATABASE_URI` da Turso.

Primeira vez (a partir da tua máquina, com os segredos de produção num ficheiro ignorado pelo git, p. ex. `.env.vercel-production` — **não** uses `.env.production.local`, que o Next carregaria nos builds locais):

```bash
turso db create biblioteca-tuga --location aws-eu-west-1
turso db tokens create biblioteca-tuga          # → DATABASE_AUTH_TOKEN
vercel link --project <projeto>
vercel blob create-store <nome> --access public --region dub1 --environment production --yes
vercel env add PAYLOAD_SECRET production --sensitive   # e DATABASE_URI, DATABASE_AUTH_TOKEN
set -a; source .env.vercel-production; set +a
npm run payload -- migrate && npm run seed      # cria as tabelas e envia PDFs/capas para o Blob
```

Depois, cada `git push` para `main` faz um deploy. Quando houver migrações novas, corre `npm run payload -- migrate` contra a Turso **antes** do push. `npm run db:reset` recusa correr contra a Turso ou com o Blob ativo.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` / `build` / `start` | Desenvolvimento / compilação de produção / servidor de produção |
| `npm run lint` / `typecheck` | ESLint (jsx-a11y estrito) / `tsc --noEmit` |
| `npm run setup` | Cria `.env`, migra e faz o seed |
| `npm run seed` | Carrega `data/*.json` na BD |
| `npm run db:reset` | Apaga a BD local, migra e faz o seed |
| `npm run data:generate` | Regenera `data/*.json` (determinístico) |
| `npm run fonts:copy` | Copia os tipos de letra de `@fontsource` |
| `npm run payload -- <cmd>` | CLI do Payload (`migrate`, `migrate:create <nome>`, …) |
| `npm run generate:types` / `generate:importmap` | Regenera `payload-types.ts` / o import map do admin |
| `npm run texts:search` / `texts:build` | Procura e gera os PDFs de texto integral |
| `npm run covers:fetch` | Descarrega as capas da Wikimedia Commons |
| `npm run test:e2e` | Playwright + axe (claro e escuro) contra `next start` na porta 4173 |
| `npm test` | `npm run build` seguido de `playwright test` |

`predev` e `prebuild` copiam o *worker* do MapLibre para `public/vendor/` (não versionado).

## Testes

`npm test` faz a compilação de produção e corre os testes Playwright em dois projetos (`light` e `dark`):
acessibilidade (axe), pesquisa, funcionalidades (descarregamentos, citações…), capas, CMS e segurança (cabeçalhos,
CSP sem violações, API anónima, CORS/CSRF, carregamentos falsos, bloqueio de contas). Os testes de CMS correm uma vez,
em série, e revertem as suas alterações. Se mudou PDFs ou `data/*.json`, execute antes `npm run db:reset`.

## Estrutura do projeto

| Caminho | Conteúdo |
|---|---|
| `app/(site)/` | Site público: início, pesquisa, livro, autores, bibliotecas, temas, dados abertos, páginas estáticas |
| `app/(payload)/` | Administração e API do Payload |
| `components/` | Componentes (`catalogue`, `directory`, `home`, `map`, `search`, `shell`, `ui`) |
| `cms/` | Coleções, controlo de acesso, regras de PDF e capas, palavras-passe, *hooks* de revalidação |
| `lib/` | Dados, pesquisa, formatação, esquemas Zod, cabeçalhos de segurança |
| `data/` | Dados de demonstração e listas de textos livres, capas e ligações de compra |
| `migrations/` | Migrações do Payload |
| `scripts/` | Seed, reset, setup, geração de dados, PDFs (`free-texts/`), capas (`covers/`) |
| `tests/e2e/` | Testes Playwright + axe |
| `db/`, `media/`, `public/vendor/`, `.env` | Locais, não versionados |

## Créditos e licenças do conteúdo

- Textos integrais: Project Gutenberg (domínio público, com a licença do PG incluída) e Wikisource (CC BY-SA 4.0). Não são
  digitalizações de edições em papel.
- Capas: Wikimedia Commons; a licença, o autor/crédito e a ligação de cada imagem constam de `data/covers.json` e da página
  de cada livro.
- Mapa: © contribuidores do OpenStreetMap, mosaicos OpenFreeMap.
- Tipos de letra: Atkinson Hyperlegible Next e Source Serif 4, licença SIL Open Font License.
- Os dados de bibliotecas, exemplares, editoras e contactos são fictícios; qualquer semelhança com a realidade é ilustrativa.
