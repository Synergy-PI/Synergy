# Arquitetura

## Visão geral

O Synergy é um **monólito fullstack em Next.js**: as páginas (React Server Components), as mutações
(Server Actions) e o acesso ao banco (Prisma) vivem no mesmo projeto e no mesmo container. Em produção o
tráfego entra pela Cloudflare e chega ao container por um túnel de saída, sem expor portas no servidor.

```mermaid
flowchart LR
  U[Navegador] -->|HTTPS| CF[Cloudflare\nDNS · TLS · WAF · Bot Fight Mode · Rate limiting]
  CF -->|Cloudflare Tunnel| T[cloudflared]
  subgraph VPS [Servidor com Docker]
    T -->|http://app:3000| APP[Container Next.js\nRSC · Server Actions · proxy.ts]
    APP -->|Prisma + mariadb| DB[(MySQL 8)]
  end
  U -. widget .-> TS[Turnstile]
  APP -. siteverify .-> TS
```

## Camadas do código

| Camada            | Pasta                 | Responsabilidade                                                                                                   |
| ----------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Rotas e páginas   | `src/app`             | Server Components que buscam dados e renderizam a UI. Formulários são Client Components pequenos                   |
| Mutações          | `src/actions`         | Server Actions (`'use server'`). Toda escrita no banco passa por aqui, com autenticação, autorização e validação   |
| Consultas         | `src/lib/data`        | Funções de leitura reutilizadas pelas páginas (selects explícitos, nunca `passwordHash`)                           |
| Validação         | `src/lib/validations` | Schemas Zod compartilhados por formulários e actions                                                               |
| Autenticação      | `src/lib/auth`        | Token JWT (`token.ts`), cookie (`session.ts`), senha (`password.ts`) e DAL (`dal.ts`)                              |
| Regras de negócio | `src/lib/plan.ts`     | Premium e prioridade de inscrição — funções puras com testes unitários                                             |
| Licitações        | `src/lib/tenders`     | Termos por nicho, pontuação de aderência, filtros e sincronização com o PNCP (regras puras com testes)             |
| Conexões com IA   | `src/lib/matching`    | Critérios de setor/estágio/faixa, prompt e conferência da resposta da IA, decisão e pendências (puros, com testes) |
| Integrações       | `src/lib/pncp`        | Cliente e validação da API oficial de consultas do PNCP                                                            |
| UI                | `src/components`      | `ui/` (primitivos), `layout/`, e componentes por domínio (`events/`, `jobs/`, ...)                                 |
| Banco             | `prisma/`             | `schema.prisma` (fonte da verdade), migrações SQL versionadas e `seed.ts`                                          |

Convenção de nomes: **código em inglês** (tabelas, variáveis, funções) e **textos da interface em português**
(`src/lib/labels.ts` traduz os enums do banco).

## Fluxo de uma requisição

1. `src/proxy.ts` roda antes das rotas `/app/*`, `/login` e `/cadastro`: faz uma verificação **otimista**
   do cookie de sessão e redireciona cedo (sem ir ao banco).
2. O layout raiz chama `getCurrentUser()` para montar o cabeçalho. A função é memoizada por requisição
   (`React.cache`), então as páginas reutilizam o resultado sem consultas extras.
3. Páginas protegidas chamam `requireUser()`, `requireRole()` ou `requirePremium()` (DAL). Essa é a
   verificação **definitiva** — o proxy nunca é a única barreira.
4. Como o layout lê cookies, todas as páginas são renderizadas dinamicamente a cada requisição
   (nada fica em cache estático), o que também evita acesso ao banco durante o `next build`.

## Fluxo de uma Server Action (ex.: publicar vaga)

```mermaid
sequenceDiagram
  participant B as Navegador (JobForm)
  participant A as createJob (src/actions/jobs.ts)
  participant D as DAL / Prisma
  B->>A: POST FormData (useActionState)
  A->>D: getCurrentUser()
  D-->>A: usuário com startup
  A->>A: jobSchema.safeParse(FormData)
  alt inválido
    A-->>B: ActionState { status: 'error', fieldErrors, values }
  else válido
    A->>D: prisma.jobPosting.create(...)
    A->>A: revalidatePath('/vagas') · redirect('/vagas/:id')
    A-->>B: navegação para a vaga criada
  end
```

Todas as actions seguem o mesmo contrato (`ActionState` em `src/lib/action-state.ts`): autenticam, validam
com Zod, checam **propriedade** (a startup só edita as próprias vagas; autor ou admin excluem posts) e
devolvem mensagens amigáveis em português. Erros de validação repopulam o formulário.

## Licitações (integração com o PNCP)

A aba **Licitações** (`/app/licitacoes`, para startups) mostra editais com propostas abertas no
[PNCP](https://pncp.gov.br) que combinam com o nicho da startup. A ideia veio do projeto LicitaAI: uma
startup com contratos públicos tem receita, e receita pesa na decisão do investidor.

```mermaid
flowchart LR
  U[Startup] -->|Buscar / Atualizar| A[requestTenderSync\nsrc/actions/tenders.ts]
  A -->|fila em memória\num estado por vez| S[sync.ts]
  S -->|GET /contratacoes/proposta\npágina a página| P[API oficial do PNCP]
  S -->|upsert + searchText| DB[(Tender · TenderSync)]
  U -->|abre a página| PG["/app/licitacoes"]
  PG -->|searchTenders| DB
  PG -->|termos do nicho| N[niches.ts]
```

**Por que copiar as licitações para o nosso banco?** A API oficial de consultas
([Swagger](https://pncp.gov.br/api/consulta/swagger-ui/index.html)) lista as contratações com propostas
abertas por estado, mas **não tem filtro por palavra-chave** e leva de 5 a 40 segundos por página. A busca
textual do portal (`/api/search`) não é uma API pública: ela derruba a maioria das conexões de clientes
automatizados (medimos ~70% de falha) e não deve ser usada. Por isso sincronizamos os editais abertos de um
estado para a tabela `Tender` e fazemos a busca localmente (medido com os 3,3 mil editais do Paraná:
cerca de 0,25 s por consulta de nicho, contra 5 a 40 s de uma única página do PNCP).

**Sincronização** (`src/lib/tenders/sync.ts`): iniciada por uma Server Action, roda em segundo plano no
próprio servidor (`after()`), uma chamada por vez e um estado por vez. Cada página é validada com Zod
(`src/lib/pncp/normalize.ts`) antes de ser gravada; ao final, o que não apareceu mais (encerrado, revogado,
suspenso) é removido. O progresso fica em `TenderSync` e a página se atualiza sozinha enquanto a busca roda.
O Paraná, por exemplo, tinha 3,3 mil editais abertos em nov/2026: 68 páginas, 13 minutos.

**Aderência ao nicho** (`src/lib/tenders/niches.ts`): editais não falam "fintech" ou "healthtech", então
cada nicho tem expressões **específicas** ("prontuário eletrônico", "gestão de frota") e palavras do
**setor** ("saúde", "transporte") que só contam quando o objeto também descreve uma solução de tecnologia
("software", "aplicativo"...). O objeto de cada edital é gravado normalizado em `Tender.searchText`
(minúsculas, sem acentos, plural reduzido, sem preposições), o que permite casar palavras inteiras com
`LIKE` no banco e
repetir o mesmo teste em memória para pontuar e explicar o resultado ("Termos encontrados").

**Listagem** (`src/components/tenders/tender-table.tsx`): os editais aparecem em tabela (objeto, órgão,
modalidade, valor estimado, encerramento e links oficiais), com paginador numerado e seletor de 20, 50 ou
100 itens por página. Página e tamanho ficam na URL (`pagina`, `porPagina`), como os demais filtros; trocar
o tamanho mantém à vista o primeiro item da página atual (`pageForPageSize`).

É uma **triagem por palavras**, não uma análise do edital: a decisão de participar continua sendo humana.

### Requisitos do edital

Clicar em uma licitação abre `/app/licitacoes/[id]`, com os requisitos de habilitação em tabela. Medimos em
nov/2026, com 65 editais do Paraná, que o gargalo é **baixar o edital do PNCP** (mediana de 17 s por
licitação, 27% dos arquivos falham na primeira tentativa); ler o texto (~0,7 s) e localizar a seção de
habilitação por regras (~40 ms) são rápidos. Por isso o usuário nunca espera pelo download:

```mermaid
flowchart LR
  S[sync.ts] -->|editais que casam com algum nicho| Q[(TenderAnalysis\nfila no banco)]
  U[Startup abre a licitação] -->|requestTenderRequirements| Q
  Q --> W[analysis.ts\num edital por vez]
  W -->|lista e baixa| P[API de integração do PNCP]
  W -->|PDF, DOCX, DOC, RTF, ZIP| T[document-text.ts]
  T --> R[requirements.ts\nregras, sem IA]
  R --> DB[(TenderRequirement)]
  DB -->|opcional| IA[requirements-ai.ts\nOpenRouter]
```

- **Fila no banco** (`src/lib/tenders/analysis.ts`): depois de sincronizar um estado, os editais que casam
  com algum nicho entram na fila; um pedido de usuário passa à frente. Falhas passageiras do PNCP são
  tentadas de novo com espera crescente (`analysis-policy.ts`). A fila é retomada quando o servidor inicia
  (`src/instrumentation.ts`). O resultado é gravado por licitação e vale para todas as startups.
- **Extração por regras** (`requirements.ts`, puro, com testes): localiza as seções de habilitação, quebra
  em cláusulas e classifica por grupo (técnica, econômico-financeira, jurídica, fiscal, declarações). Guarda
  o texto literal e a página; nada é reescrito.
- **IA opcional** (`requirements-ai.ts`): as cláusulas já localizadas vão numeradas ao modelo em uma única
  chamada; ele devolve, por cláusula, exigência ou procedimento, categoria, título curto e destaque. A
  resposta é conferida antes de gravar (todas as cláusulas, valores conhecidos, todo número do título
  presente no texto). Usa a chave do OpenRouter de quem pediu (perfil, cifrada) ou a do servidor
  (`OPENROUTER_API_KEY`); sem chave, a tabela por regras continua disponível. Ver
  [Chaves de IA e dados enviados à IA](#chaves-de-ia-e-dados-enviados-à-ia).

## Conexões com IA (startup × investidor)

Tela `/app/conexoes`. O investidor vê as startups que combinam com a sua tese, e a startup vê os investidores
que combinam com ela, já ordenados; ninguém escolhe o par. O match principal é por regras, e a IA só compara a
tese com a descrição dos melhores candidatos. A decisão sobre o contato é sempre de uma pessoa.

```mermaid
flowchart LR
  A[Perfis do banco] --> R{Regras: setor\ne estágio}
  R -- falhou --> X[Fora da tese\ncom o motivo]
  R -- falta dado --> P[Precisam de\ninformação]
  R -- atendidos --> S[Pontuação: setor 35\n+ estágio 25 + faixa 20]
  S --> T[5 melhores: IA compara\nas teses, em segundo plano]
  T --> C[Conferência dos trechos\n+ até 20 pontos]
  C --> L[Lista ordenada]
  L --> D[Análise detalhada\ne decisão humana]
```

- `rules.ts`: critérios. Setor e estágio eliminam; valor fora da faixa vale 0 ponto e gera pendência.
- `score.ts`: pontuação (setor 35, estágio 25, faixa 20 ou 10 sem valor, tese 20/10/0; divergência zera a
  tese), ordenação e escolha dos 5 melhores para a IA.
- `ai.ts`: instrução (`MATCH_SYSTEM_PROMPT`), dados enviados e conferência da resposta (trecho literal e curto,
  explicação própria, nenhum número ausente das fichas).
- `reviews.ts`: chamada à IA, cache por par em `MatchThesisReview` (vale enquanto o hash das fichas, da versão
  e do modelo não muda) e fila em segundo plano, uma chamada a cada 3,5 s. A tela pede a fila pela action
  `requestThesisReviews` e se atualiza sozinha até terminar.
- `board.ts`: monta a lista de quem abriu a tela; `run.ts`: a análise detalhada de um par (usa o cache),
  gravada em `MatchAnalysis` com a versão (`MATCHING_VERSION`).
- `decide.ts`: decisão sugerida, motivos, pendências e consultas externas **previstas** (CNPJ na Receita
  Federal, CVM), não executadas nesta versão.
- Testes: `matching.test.ts` (os quatro cenários do enunciado, `fixtures.ts`) e `score.test.ts`. O seed cria
  as fichas (`lume@`, `lume-ideacao@`, `lume-sem-valor@`, `trilha@`, `palco@`, `atelie@`, `i02@` e
  `i02-expansao@demo.local`).

## Chaves de IA e dados enviados à IA

- **Chave por usuário**: qualquer tipo de conta cadastra a própria chave do OpenRouter no perfil
  (`/app/perfil#ia`). Ela é usada só nos pedidos feitos pelo próprio usuário: as filas guardam quem pediu
  (`aiRequestedById`, `requestedById`) e `resolveAiKey(userId)` (`src/lib/ai/keys.ts`) só lê a linha
  desse usuário. Sem chave própria, vale a do servidor (`OPENROUTER_API_KEY`), se houver.
- **Armazenamento**: a chave é cifrada com AES-256-GCM (`src/lib/crypto/secret-box.ts`), com chave
  derivada de `SESSION_SECRET` por HKDF e o id do dono como dado autenticado: o valor cifrado não abre se
  for copiado para a linha de outro usuário. Não dá para guardar só um hash, porque a chave precisa voltar
  ao texto original para ser enviada ao OpenRouter. O navegador só vê os 4 últimos caracteres.
- **Dados pessoais**: antes de sair para a IA, o texto livre dos usuários passa por `redactForAi`
  (`src/lib/ai/redact.ts`, puro, com testes), que troca e-mails, links, telefones, CPF, CNPJ, CEP, perfis
  de redes sociais e os nomes das partes por marcadores (`[e-mail]`, `[nome]`...). Na conexão
  startup × investidor os nomes também não são enviados. Nas licitações só vão o objeto e as cláusulas do
  edital, que são públicos; nenhum dado do usuário é enviado.

## Autenticação e autorização

- **Senhas** com bcrypt (custo 12). No login a comparação acontece mesmo quando o e-mail não existe, para
  não revelar contas pelo tempo de resposta.
- **Sessão** stateless: JWT HS256 assinado com `SESSION_SECRET` (≥ 32 caracteres), guardado em cookie
  `HttpOnly`, `SameSite=Lax`, `Secure` em produção, validade de 7 dias. O payload carrega apenas `sub`
  (id do usuário) e `role`; dados do usuário (plano, perfis) vêm sempre do banco.
- **Autorização** por perfil (`Role`) e por plano (`Plan`). `hasPremium()` libera admins automaticamente.
- **Proteção contra abuso**: limitador em memória para login/cadastro (`src/lib/rate-limit.ts`), Turnstile
  opcional nos formulários e, na borda, rate limiting e Bot Fight Mode da Cloudflare (ver `docs/deploy.md`).
- **Cabeçalhos de segurança** em `next.config.ts` (`nosniff`, `X-Frame-Options`, `Referrer-Policy`,
  `Permissions-Policy`, HSTS). O Next.js ainda aplica verificação de `Origin` (CSRF) nas Server Actions.

## Regras de negócio centrais

| Regra                                                            | Onde                                          | Teste                                 |
| ---------------------------------------------------------------- | --------------------------------------------- | ------------------------------------- |
| Comunidade, roadmap e templates só para Premium                  | `hasPremium`, `requirePremium`, `PremiumGate` | `src/lib/plan.test.ts`                |
| Investidores confirmam presença publicamente, sem limite         | `canRegisterForEvent`                         | `src/lib/plan.test.ts`                |
| Janela de prioridade: só Premium se inscreve até `priorityUntil` | `canRegisterForEvent`                         | `src/lib/plan.test.ts`                |
| Capacidade do evento                                             | `canRegisterForEvent`                         | `src/lib/plan.test.ts`                |
| Datas digitadas são horário de Brasília                          | `parseDateTimeLocal`                          | `src/lib/validations/events.test.ts`  |
| Licitação só aparece para o nicho se casar com os termos dele    | `matchTender`                                 | `src/lib/tenders/niches.test.ts`      |
| Só licitações que aceitam propostas entram no banco              | `parseTender`                                 | `src/lib/pncp/normalize.test.ts`      |
| Um estado não é sincronizado de novo em menos de 3 horas         | `syncAvailability`                            | `src/lib/tenders/sync-policy.test.ts` |

## Decisões técnicas (resumo das ADRs)

1. **Next.js fullstack em vez de Django + React separados** — um único repositório, uma linguagem
   (TypeScript) para front e back, deploy de um container só e menos integração a manter. O time
   continua com React no front, como planejado.
2. **MySQL 8** — mantido conforme o planejamento da equipe (modelagem em DBML/dbdiagram.io).
3. **Prisma 7** — schema declarativo próximo do DBML, migrações SQL versionadas e cliente tipado.
   No Prisma 7 a URL do banco fica em `prisma.config.ts` e o cliente usa um _driver adapter_
   (`@prisma/adapter-mariadb`, compatível com MySQL). O pacote `mariadb` é fixado em versão corrigida
   via `overrides` no `package.json`.
4. **Autenticação própria seguindo o guia oficial do Next.js** — menos dependências e um fluxo
   transparente para aprendizado. Se o produto precisar de login social, recuperação de senha por e-mail
   ou 2FA, migrar para Auth.js ou Better Auth é um passo natural (ver roadmap).
5. **Server Actions em vez de API REST** — menos código de integração; a segurança é tratada em cada
   action. Se surgir um cliente externo (app mobile), expor Route Handlers em `src/app/api`.
6. **Tailwind sem biblioteca de componentes** — primitivos próprios e simples em `src/components/ui`.
   A equipe pode adotar shadcn/ui depois sem reescrever páginas.
7. **Cloudflare Tunnel em vez de portas abertas** — o servidor não expõe 80/443; WAF e proteção contra
   bots não podem ser contornados acessando o IP de origem diretamente.

## Limitações conhecidas

- Upgrade Premium é **simulado** (não há cobrança). Integração com gateway de pagamento está no backlog.
- O limitador de requisições é em memória: funciona para uma instância. Com várias réplicas, usar Redis
  ou confiar apenas no rate limiting da Cloudflare.
- Não há envio de e-mails (confirmação de conta, recuperação de senha).
- A sincronização de licitações é **manual** (botão na página) e a fila vive na memória do servidor: vale
  para uma instância e é interrompida se o container reiniciar (basta pedir de novo). Não há agendamento
  diário ainda.
- A aderência das licitações ao nicho é por palavras-chave: há falsos positivos e editais relevantes que
  usam outro vocabulário ficam de fora. Os termos ficam em `src/lib/tenders/niches.ts`.
- Custos das licitações que crescem com o volume: cada sincronização baixa de novo todos os editais abertos
  do estado (não é incremental) e a consulta por nicho percorre todas as licitações do recorte (dezenas de
  `LIKE` por linha). Serve para alguns estados; para o Brasil inteiro (~30 mil editais) vale sincronizar só
  o que mudou e gravar a aderência no momento da sincronização.
- Sem CSP (Content Security Policy) estrita ainda — exige nonces nos scripts do Next.js.
