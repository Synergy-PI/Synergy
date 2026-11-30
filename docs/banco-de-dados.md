# Banco de dados

MySQL 8 com Prisma 7. A fonte da verdade é `prisma/schema.prisma`; cada alteração gera uma migração SQL
versionada em `prisma/migrations`. O arquivo [`banco-de-dados.dbml`](banco-de-dados.dbml) pode ser colado no
[dbdiagram.io](https://dbdiagram.io) para visualizar o diagrama.

## Diagrama

```mermaid
erDiagram
  User ||--o| StartupProfile : "startup"
  User ||--o| InvestorProfile : "investor"
  User ||--o| ProfessionalProfile : "professional"
  Niche ||--o{ StartupProfile : "segmenta"
  User ||--o{ Event : "organiza"
  Event ||--o{ EventAttendance : "inscrições"
  User ||--o{ EventAttendance : "participa"
  StartupProfile ||--o{ JobPosting : "publica"
  User ||--o{ ForumPost : "escreve"
  ForumPost ||--o{ ForumReply : "respostas"
  User ||--o{ ForumReply : "escreve"
  RoadmapStep ||--o{ RoadmapProgress : "progresso"
  StartupProfile ||--o{ RoadmapProgress : "conclui"
  User ||--o| UserAiKey : "chave de IA"
  Tender ||--o| TenderAnalysis : "análise"
  TenderAnalysis ||--o{ TenderRequirement : "requisitos"
  User ||--o{ TenderAnalysis : "pediu a IA"
  Niche }o--o{ InvestorProfile : "setores do investidor"
  StartupProfile ||--o{ MatchAnalysis : "ficha A"
  InvestorProfile ||--o{ MatchAnalysis : "ficha B"
  User ||--o{ MatchAnalysis : "pediu / decidiu"
  StartupProfile ||--o{ MatchThesisReview : "par"
  InvestorProfile ||--o{ MatchThesisReview : "par"

  User {
    string id PK
    string name
    string email UK
    string passwordHash
    enum role "STARTUP | INVESTOR | PROFESSIONAL | ADMIN"
    enum plan "FREE | PREMIUM"
    datetime planActivatedAt
  }
  StartupProfile {
    string id PK
    string userId FK
    string name
    string pitch
    enum stage
    int nicheId FK
  }
  Event {
    string id PK
    string title
    enum type
    enum origin "INTERNAL | EXTERNAL"
    datetime startsAt
    datetime priorityUntil
    int capacity
    string organizerId FK
  }
  JobPosting {
    string id PK
    string startupId FK
    string title
    enum type "CLT | PJ | FREELANCE | INTERNSHIP"
    enum workMode "REMOTE | HYBRID | ONSITE"
    boolean isActive
  }
  LandingPageTemplate {
    int id PK
    string name
    string category
    string fileUrl
  }
  Tender {
    string id PK
    string pncpId UK "número de controle PNCP"
    text object
    text searchText "objeto normalizado para busca"
    string agencyName
    string uf
    string modalityName
    decimal estimatedValue
    datetime closesAt
    datetime lastSeenAt
  }
  TenderAnalysis {
    string tenderId PK
    enum status "PENDING | RUNNING | SUCCEEDED | UNAVAILABLE"
    int priority
    int attempts
    datetime nextAttemptAt
    json documents
    enum aiStatus "NONE | PENDING | RUNNING | SUCCEEDED | FAILED"
    string aiRequestedById FK
  }
  TenderRequirement {
    string id PK
    string tenderId FK
    int position
    enum category
    boolean procedural
    text text "texto literal da cláusula"
    int page
    string aiTitle
    boolean aiHighlight
  }
  MatchAnalysis {
    string id PK
    string startupId FK
    string investorId FK
    string requestedById FK
    enum outcome "RECOMMENDED | NOT_RECOMMENDED | NEEDS_REVIEW"
    json result "fichas, critérios, IA, pendências"
    string aiModel
    string version
    enum decision "PENDING | CONTACT | DECLINED"
    string decidedById FK
  }
  UserAiKey {
    string userId PK
    string ciphertext "AES-256-GCM"
    string last4
  }
  TenderSync {
    string uf PK
    enum status "RUNNING | SUCCEEDED | FAILED"
    datetime heartbeatAt
    datetime completedAt
    int pagesDone
    int totalPages
    int tenderCount
  }
```

`Tender` e `TenderSync` são um espelho das licitações abertas no PNCP (ver
[Licitações](arquitetura.md#licitações-integração-com-o-pncp)). O vínculo com a startup é calculado em tempo
de consulta, a partir do nicho. `TenderAnalysis` e `TenderRequirement` guardam os requisitos lidos do edital
de cada licitação (um resultado por licitação, compartilhado por todas as startups) e somem em cascata quando
a licitação sai do banco.

## Tabelas

| Tabela                     | Finalidade                                                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `User`                     | Conta de acesso: e-mail único, hash da senha, perfil (`role`) e plano (`plan`). Nunca exponha `passwordHash`                                                        |
| `Niche`                    | Nichos de mercado (fintech, healthtech...). Carregados pelo seed; usados para segmentar startups                                                                    |
| `StartupProfile`           | Dados da startup (1:1 com `User` de perfil STARTUP): nome, pitch, estágio, nicho, cidade, site e valor buscado (`fundingAsk`, usado nas Conexões com IA)            |
| `InvestorProfile`          | Dados do investidor anjo: empresa/fundo, tese, faixa de ticket, LinkedIn, setores (`niches`, N:N com `Niche`) e estágios aceitos (`stages`, JSON de `StartupStage`) |
| `ProfessionalProfile`      | Dados do profissional: título, bio, habilidades, links, disponibilidade para freelance                                                                              |
| `Event`                    | Eventos internos ou externos: datas, local/online, capacidade, `priorityUntil` (janela Premium)                                                                     |
| `EventAttendance`          | Inscrição/presença (única por evento + usuário). Para investidores, é a presença pública                                                                            |
| `JobPosting`               | Vagas publicadas por startups: tipo, modelo de trabalho, faixa salarial, habilidades, ativa/inativa                                                                 |
| `ForumPost` / `ForumReply` | Comunidade (Premium): publicações e respostas com autor                                                                                                             |
| `RoadmapStep`              | Passos do roadmap burocrático agrupados por fase (seed)                                                                                                             |
| `RoadmapProgress`          | Passos concluídos por startup (único por startup + passo)                                                                                                           |
| `LandingPageTemplate`      | Catálogo de templates (arquivos em `public/templates`)                                                                                                              |
| `Tender`                   | Licitações com propostas abertas copiadas da API oficial do PNCP (única por `pncpId`); `searchText` é o objeto normalizado usado na busca por nicho e palavra-chave |
| `TenderSync`               | Controle da sincronização de licitações por estado (uma linha por UF): situação, progresso e data da última atualização completa                                    |
| `TenderAnalysis`           | Fila e resultado da leitura dos documentos de uma licitação (1:1 com `Tender`): situação, tentativas, documentos lidos e a organização opcional por IA              |
| `TenderRequirement`        | Cláusulas da seção de habilitação do edital: texto literal, documento, página, categoria e, quando houver, a classificação da IA (título, destaque)                 |
| `MatchAnalysis`            | Cada execução das Conexões com IA (startup × investidor): cópia das fichas, critérios, resposta conferida da IA, pendências, versão do módulo e a decisão humana    |
| `MatchThesisReview`        | Cache e fila da comparação de teses pela IA, um por par startup × investidor; vale enquanto `inputHash` (fichas + versão + modelo) não muda                         |
| `UserAiKey`                | Chave do OpenRouter do usuário (1:1 com `User`), cifrada com AES-256-GCM; só os últimos 4 caracteres são exibidos                                                   |

### Enums

| Enum                        | Valores                                                             |
| --------------------------- | ------------------------------------------------------------------- |
| `Role`                      | `STARTUP`, `INVESTOR`, `PROFESSIONAL`, `ADMIN`                      |
| `Plan`                      | `FREE`, `PREMIUM`                                                   |
| `StartupStage`              | `IDEA`, `VALIDATION`, `MVP`, `TRACTION`, `SCALE`                    |
| `EventType`                 | `HACKATHON`, `MEETUP`, `PITCH_DAY`, `WORKSHOP`, `DEMO_DAY`, `OTHER` |
| `EventOrigin`               | `INTERNAL`, `EXTERNAL`                                              |
| `JobType`                   | `CLT`, `PJ`, `FREELANCE`, `INTERNSHIP`                              |
| `WorkMode`                  | `REMOTE`, `HYBRID`, `ONSITE`                                        |
| `TenderSyncStatus`          | `RUNNING`, `SUCCEEDED`, `FAILED`                                    |
| `TenderAnalysisStatus`      | `PENDING`, `RUNNING`, `SUCCEEDED`, `UNAVAILABLE`                    |
| `TenderAiStatus`            | `NONE`, `PENDING`, `RUNNING`, `SUCCEEDED`, `FAILED`                 |
| `TenderRequirementCategory` | `TECHNICAL`, `FINANCIAL`, `LEGAL`, `FISCAL`, `DECLARATION`, `OTHER` |
| `MatchOutcome`              | `RECOMMENDED`, `NOT_RECOMMENDED`, `NEEDS_REVIEW`                    |
| `MatchDecision`             | `PENDING`, `CONTACT`, `DECLINED`                                    |
| `MatchReviewStatus`         | `PENDING`, `RUNNING`, `SUCCEEDED`, `FAILED`                         |

Os rótulos em português de cada valor ficam em `src/lib/labels.ts`.

## Convenções

- Chaves primárias `cuid()` (texto) nas entidades de negócio; `autoincrement` em tabelas de catálogo
  (`Niche`, `RoadmapStep`, `LandingPageTemplate`).
- `createdAt`/`updatedAt` em todas as entidades editáveis.
- Exclusão em cascata de perfis, inscrições, vagas, respostas e progresso quando o pai é removido.
- Textos longos usam `@db.Text`; o restante é `VARCHAR(191)` (padrão do Prisma para MySQL com utf8mb4).
- Datas são armazenadas em UTC. Entradas de formulário são interpretadas como horário de Brasília
  (`parseDateTimeLocal`) e exibidas com `Intl` em `America/Sao_Paulo` (`src/lib/format.ts`).
- `Tender` guarda apenas licitações que aceitam propostas: as encerradas, revogadas ou suspensas são
  removidas ao fim de cada sincronização do estado. Tabelas ligadas a `Tender` precisam de
  `onDelete: Cascade` (como `TenderAnalysis`), ou essa remoção deve virar uma marcação antes (ver backlog em
  `docs/roadmap-do-produto.md`).
- Segredos de usuários (`UserAiKey.ciphertext`) são cifrados com uma chave derivada de `SESSION_SECRET`
  (`src/lib/crypto/secret-box.ts`). Trocar o `SESSION_SECRET` invalida as chaves salvas.

## Como alterar o modelo

```bash
# 1. Edite prisma/schema.prisma
# 2. Gere e aplique a migração no banco local
npm run db:migrate -- --name adiciona_campo_x
# 3. Regenere o Prisma Client (no Prisma 7 o `migrate dev` não faz isso) e reinicie o `npm run dev`
npm run db:generate
# 4. Commite a pasta prisma/migrations/<timestamp>_adiciona_campo_x junto com o código
# 5. Atualize este documento e o DBML
```

Em produção o container executa `prisma migrate deploy` ao iniciar, aplicando apenas as migrações pendentes.
Nunca edite uma migração já aplicada em produção: crie uma nova.

## Dicas

- `npm run db:studio` abre o Prisma Studio para inspecionar e editar dados.
- `npm run db:reset` apaga o banco local, reaplica as migrações e roda o seed.
- Em desenvolvimento a `DATABASE_URL` usa o usuário `root` porque o `migrate dev` cria um _shadow database_
  temporário. Em produção use o usuário restrito (`synergy`).
