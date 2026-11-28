# Segurança

A Biblioteca Geral da Tuga é um projeto de demonstração (dados fictícios), mas segue as boas práticas
atuais (OWASP ASVS / Top 10). Este documento resume as medidas aplicadas e explica como comunicar uma
vulnerabilidade.

## Comunicar uma vulnerabilidade

Não abra um issue público. Use o **aviso de segurança privado do GitHub**: no repositório, separador
**Security → Advisories → Report a vulnerability** (abre um issue privado, visível apenas para quem
mantém o projeto). Indique:

- o endereço ou ficheiro afetado e os passos para reproduzir;
- o impacto que espera (o que um atacante consegue fazer);
- se possível, uma sugestão de correção.

Respondemos assim que possível. Pedimos que não divulgue o problema antes de haver correção.
Não faça testes que apaguem dados, bloqueiem contas de outras pessoas ou sobrecarreguem o servidor.

## Medidas aplicadas

### Cabeçalhos HTTP (todas as rotas — `lib/security-headers.ts`)

| Cabeçalho | Valor |
|---|---|
| `Content-Security-Policy` | política estrita no site; política própria em `/admin` (ver abaixo) |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` — só em produção com `SITE_URL` em `https://` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | câmara, microfone, geolocalização, pagamentos, USB, série, HID, Bluetooth, MIDI, sensores, captura de ecrã… desativados |
| `X-Frame-Options` | `DENY` (e `frame-ancestors 'none'` na CSP) |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `X-Powered-By` | removido |

**CSP do site público:**

```
default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self';
img-src 'self' <SITE_URL> data: blob: https://tiles.openfreemap.org; font-src 'self';
connect-src 'self' https://tiles.openfreemap.org; worker-src 'self' blob:;
manifest-src 'self'; media-src 'self'; frame-src 'none'; object-src 'none';
base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests (só em produção https)
```

- **Porquê `'unsafe-inline'` em `script-src`:** as páginas são geradas estaticamente (≈1450) e
  regeneradas quando o catálogo muda. Um *nonce* por pedido obrigaria a gerar todas as páginas a cada
  visita. *Hashes* também não servem: cada página leva os scripts inline do Next.js (dados RSC,
  `self.__next_f.push(…)`), diferentes por página e por regeneração, e o navegador ignora
  `'unsafe-inline'` logo que exista um *hash*. O risco fica limitado porque não há scripts de terceiros,
  `'unsafe-eval'` não é permitido, o React escapa todo o conteúdo e nenhum dado do CMS é inserido como
  HTML.
- **Estilos:** sem `'unsafe-inline'` — o site não usa atributos `style` (só classes CSS).
- **Mapa:** o MapLibre corre o *worker* a partir de `/vendor/maplibre-gl-worker.mjs` (mesma origem,
  copiado de `node_modules` antes de `dev`/`build`) e só fala com `tiles.openfreemap.org`, e apenas
  depois de a pessoa pedir o mapa.

**CSP de `/admin`** (Payload): igual em espírito, mas com `style-src 'self' 'unsafe-inline'` (a
interface do Payload usa estilos inline), `img-src`/`font-src` com `data:`, `frame-src 'self'` e
`connect-src` limitado à própria origem e a `SITE_URL`. Esta política aplica-se só a `/admin`.

Em `next dev` a política admite `'unsafe-eval'`, estilos inline e WebSockets (necessários ao modo de
desenvolvimento); nunca no *build* de produção.

### Contas da equipa (Payload — `cms/collections.ts`, `cms/password-policy.ts`)

- Palavras-passe com **pelo menos 12 caracteres** (máx. 128, não repetitivas, sem o endereço de
  e-mail), verificadas ao criar, alterar e repor a palavra-passe.
- **Bloqueio** da conta durante 15 minutos após 5 tentativas falhadas.
- Sessão de 2 horas (renovada enquanto o painel está a ser usado).
- *Cookie* `HttpOnly`, `SameSite=Strict` e `Secure` em produção (https).
- **CORS e CSRF** limitados a `SITE_URL` (e a `localhost:3000`/`4173` quando o site corre localmente):
  pedidos com o *cookie* vindos de outras origens são tratados como anónimos.
- Só administradores criam contas, desbloqueiam contas ou mudam perfis e bibliotecas.
- **Permissões por perfil.** O catálogo (obras, autores, edições, temas, assuntos, bibliotecas, municípios,
  distritos e «mais vistos») só é criado, alterado e apagado por **administradores**. Um **bibliotecário**
  gere apenas as existências (`items`) e os PDF (`files`) da **sua** biblioteca (cada um só altera o que
  carregou); nas capas só altera as suas. O campo «carregado por» (`uploadedBy`) é definido no carregamento
  e ninguém o consegue reatribuir pela API.
- **Endereços (URL) escritos no CMS** (site da biblioteca, páginas de editoras, origem do texto e das capas,
  licença) só aceitam `https://` (`lib/safe-url.ts`); o site volta a verificá-los antes de os pôr num `href`.
  O registo do "primeiro utilizador" (`/api/users/first-register`) só funciona com a base de dados vazia.
- Sem Gravatar (não envia o *hash* dos e-mails da equipa a terceiros).
- O `PAYLOAD_SECRET` é obrigatório; em produção o arranque falha se tiver menos de 32 caracteres.

### API REST (`/api`)

- Público (só leitura): catálogo (obras, edições, autores, assuntos, temas, bibliotecas, existências,
  "mais vistos"). As escritas exigem sessão e respeitam os perfis.
- **Nunca públicos:** `users` (e-mails, perfis, *hashes*), `files` (PDF carregados, quem os carregou,
  URL internos) e o próprio ficheiro em `/api/files/file/…`. Numa existência pública, o PDF aparece só
  como número (sem nome nem URL).
- GraphQL desativado.

### Carregamento de ficheiros (`cms/upload-guards.ts`)

- O tipo declarado pelo navegador e o nome do ficheiro não são de confiança: o servidor lê os
  primeiros bytes (*magic bytes*). Um PDF tem de começar por `%PDF-`. As capas (coleção `covers`)
  aceitam só JPEG, PNG e WebP.
- SVG, HTML e XML são sempre recusados (podem conter scripts).
- A extensão tem de corresponder ao conteúdo; o tipo guardado é o detetado.
- Limite de 60 MB por PDF localmente e 4 MB na Vercel (limite de 4,5 MB por pedido das funções); 4 MB nas capas; sem "colar URL" (o servidor não descarrega ficheiros de terceiros).

### Capas (`covers`)

- Imagens com licença livre (domínio público, CC0, CC BY, CC BY-SA). `alt`, autor/crédito, licença e
  página de origem (só `https://`) são obrigatórios e aparecem na página do livro.
- Leitura pública (o site mostra-as: em produção diretamente do Vercel Blob, cujo anfitrião entra na CSP `img-src` só quando o Blob está configurado; localmente a partir da nossa origem); só a equipa cria,
  e só o autor do carregamento ou um administrador altera/apaga. Quem carregou não é público.
- Cópias redimensionadas com `sharp` (200 e 400 px de largura). Os ficheiros recebidos nunca são
  executados nem interpretados como HTML (`X-Content-Type-Options: nosniff`, sem SVG).

### Descarga de PDF (`/descarregar/…`, `lib/pdf-response.ts`)

- Só existências em domínio público e marcadas "PDF"; o nome guardado nunca sai da pasta dos PDF
  (proteção contra *path traversal*).
- `Content-Disposition: attachment` com nome ASCII e `filename*` UTF-8 (RFC 6266/5987),
  `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-cache` com `ETag` (o navegador volta a
  confirmar, porque os direitos podem mudar no CMS).
- Só `GET` e `HEAD`; outros métodos recebem 405.

### Segredos e configuração

- `.env` (segredo, palavras-passe) é criado por `npm run setup` com valores aleatórios fortes
  (`crypto.randomBytes`), com permissões 600, e nunca é impresso no terminal.
- `.gitignore` exclui todos os `.env*` exceto `.env.example` (só marcadores), a base de dados (`db/`),
  os PDF (`media/`) e os relatórios de testes.
- Em produção: `SITE_URL=https://…` **antes** de `npm run build` (ativa HSTS,
  `upgrade-insecure-requests` e *cookies* `Secure`).

### Dependências

`npm audit` é revisto antes de cada publicação. Aviso conhecido e aceite: `esbuild ≤ 0.24.2`
(moderado), dentro de `drizzle-kit`, usado pelo `@payloadcms/db-sqlite` só para gerar migrações na
linha de comandos; o problema afeta o servidor de desenvolvimento do esbuild, que este projeto nunca
inicia. Sem correção disponível a montante.

## Testes

`tests/e2e/security.spec.ts` (Playwright) verifica os cabeçalhos, zero violações da CSP nas páginas
principais (incluindo o mapa aberto e o `/admin`), a API anónima, CORS/CSRF, a recusa de ficheiros
falsos, a política de palavras-passe e o bloqueio de contas (com uma conta temporária).
