// Comparação de teses pela IA: chamada, cache por par e fila em segundo plano.
//
// A lista de conexões pede a comparação só dos melhores candidatos (ver score.ts). Cada par guarda o
// resultado com um hash do que foi enviado (fichas, versão do módulo e modelo): enquanto as fichas não
// mudam, abrir a tela de novo ou abrir a análise detalhada não gasta outra chamada.
import 'server-only';
import { createHash } from 'node:crypto';
import { Prisma } from '@/generated/prisma/client';
import { resolveAiKey } from '@/lib/ai/keys';
import { AiError, aiModel, chatJson } from '@/lib/ai/openrouter';
import { getInvestorCard, getStartupCard } from '@/lib/data/matching';
import { prisma } from '@/lib/prisma';
import {
  buildMatchAiInput,
  MATCH_SYSTEM_PROMPT,
  parseMatchAiResponse,
  type AiAssessment,
} from './ai';
import { aiSkipReason, MATCHING_VERSION, type AiRun } from './decide';
import { evaluateCriteria, type InvestorCard, type StartupCard } from './rules';
import type { ThesisState } from './score';

/** Os modelos gratuitos aceitam 20 chamadas por minuto: uma a cada 3,5 s com folga. */
const AI_MIN_INTERVAL_MS = 3_500;
/** Execução sem sinal de vida por mais que isso foi interrompida (ex.: o servidor reiniciou). */
const RUNNING_STALE_MS = 3 * 60_000;
/** Uma falha só é tentada de novo depois disso, para não gastar a cota em sequência. */
const FAILED_RETRY_MS = 5 * 60_000;

type Runtime = { running: boolean; lastCallAt: number };
// Guardado em globalThis para sobreviver ao hot reload em desenvolvimento.
const globalRuntime = globalThis as unknown as { __synergyMatchReviews?: Runtime };
const runtime: Runtime = (globalRuntime.__synergyMatchReviews ??= {
  running: false,
  lastCallAt: 0,
});

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Identifica o que a IA recebe: mudou a ficha, a versão ou o modelo, o resultado antigo não vale. */
export function thesisInputHash(startup: StartupCard, investor: InvestorCard): string {
  return createHash('sha256')
    .update(`${MATCHING_VERSION}\n${aiModel()}\n${buildMatchAiInput(startup, investor)}`)
    .digest('hex');
}

/** Chama a IA para um par e confere a resposta. Nunca lança: falhas voltam como `failed`. */
export async function callThesisAi(
  startup: StartupCard,
  investor: InvestorCard,
  userId: string | null,
): Promise<AiRun> {
  const input = buildMatchAiInput(startup, investor);
  const key = await resolveAiKey(userId);
  if (!key) {
    return {
      status: 'failed',
      error: 'Nenhuma chave de IA configurada (perfil do usuário ou servidor).',
      model: null,
      input,
    };
  }
  const wait = runtime.lastCallAt + AI_MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await sleep(wait);
  runtime.lastCallAt = Date.now();

  const startedAt = Date.now();
  try {
    const response = await chatJson({
      apiKey: key.apiKey,
      system: MATCH_SYSTEM_PROMPT,
      user: input,
    });
    const parsed = parseMatchAiResponse(response.content, startup, investor);
    if (!parsed.ok) return { status: 'failed', error: parsed.reason, model: response.model, input };
    return {
      status: 'done',
      model: response.model,
      durationMs: Date.now() - startedAt,
      input,
      assessment: parsed.assessment,
    };
  } catch (error) {
    if (!(error instanceof AiError)) console.error('[conexões] falha na IA', error);
    const message = error instanceof AiError ? error.message : 'Erro inesperado ao consultar a IA.';
    return { status: 'failed', error: message, model: aiModel(), input };
  }
}

/** Grava o resultado de uma chamada no cache do par. */
export async function saveThesisReview(
  startupId: string,
  investorId: string,
  inputHash: string,
  run: AiRun,
  requestedById: string | null,
): Promise<void> {
  if (run.status === 'skipped') return;
  const data =
    run.status === 'done'
      ? {
          status: 'SUCCEEDED' as const,
          assessment: run.assessment as unknown as Prisma.InputJsonValue,
          aiModel: run.model,
          durationMs: run.durationMs,
          error: null,
        }
      : {
          status: 'FAILED' as const,
          assessment: Prisma.DbNull,
          aiModel: run.model,
          durationMs: null,
          error: run.error.slice(0, 300),
        };
  await prisma.matchThesisReview.upsert({
    where: { startupId_investorId: { startupId, investorId } },
    create: { startupId, investorId, inputHash, input: run.input, requestedById, ...data },
    update: { inputHash, input: run.input, heartbeatAt: null, ...data },
  });
}

/** Resultado em cache ainda válido para o par, no formato de uma execução da IA. */
export async function cachedThesisRun(
  startupId: string,
  investorId: string,
  inputHash: string,
): Promise<AiRun | null> {
  const row = await prisma.matchThesisReview.findUnique({
    where: { startupId_investorId: { startupId, investorId } },
    select: {
      status: true,
      inputHash: true,
      assessment: true,
      input: true,
      aiModel: true,
      durationMs: true,
    },
  });
  if (!row || row.status !== 'SUCCEEDED' || row.inputHash !== inputHash || !row.assessment) {
    return null;
  }
  return {
    status: 'done',
    model: row.aiModel ?? aiModel(),
    durationMs: row.durationMs ?? 0,
    input: row.input ?? '',
    assessment: row.assessment as unknown as AiAssessment,
  };
}

export type ReviewRow = {
  startupId: string;
  investorId: string;
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  inputHash: string;
  assessment: unknown;
  error: string | null;
};

export async function listThesisReviews(
  where: { investorId: string } | { startupId: string },
): Promise<ReviewRow[]> {
  return prisma.matchThesisReview.findMany({
    where,
    select: {
      startupId: true,
      investorId: true,
      status: true,
      inputHash: true,
      assessment: true,
      error: true,
    },
  });
}

/** Como a lista enxerga o cache de um par (um hash diferente é um resultado desatualizado). */
export function thesisStateOf(row: ReviewRow | undefined, inputHash: string): ThesisState {
  if (!row || row.inputHash !== inputHash) return { state: 'not_requested' };
  if (row.status === 'SUCCEEDED' && row.assessment) {
    return { state: 'done', assessment: row.assessment as AiAssessment };
  }
  if (row.status === 'FAILED') return { state: 'failed', error: row.error ?? 'Falha na IA.' };
  return { state: 'queued' };
}

/**
 * Coloca na fila os pares sem resultado válido. Não repete o que já está na fila, o que já foi feito
 * com as mesmas fichas, nem uma falha recente. Devolve quantos pares entraram na fila.
 */
export async function enqueueThesisReviews(
  pairs: ReadonlyArray<{ startupId: string; investorId: string; inputHash: string }>,
  requestedById: string,
): Promise<number> {
  if (pairs.length === 0) return 0;
  const now = Date.now();
  const rows = await prisma.matchThesisReview.findMany({
    where: { OR: pairs.map(({ startupId, investorId }) => ({ startupId, investorId })) },
    select: {
      startupId: true,
      investorId: true,
      status: true,
      inputHash: true,
      heartbeatAt: true,
      updatedAt: true,
    },
  });
  let queued = 0;
  for (const pair of pairs) {
    const row = rows.find(
      (r) => r.startupId === pair.startupId && r.investorId === pair.investorId,
    );
    if (row && row.inputHash === pair.inputHash) {
      if (row.status === 'SUCCEEDED' || row.status === 'PENDING') continue;
      if (row.status === 'FAILED' && now - row.updatedAt.getTime() < FAILED_RETRY_MS) continue;
      if (
        row.status === 'RUNNING' &&
        row.heartbeatAt &&
        now - row.heartbeatAt.getTime() < RUNNING_STALE_MS
      ) {
        continue;
      }
    }
    const data = {
      status: 'PENDING' as const,
      inputHash: pair.inputHash,
      requestedById,
      error: null,
      heartbeatAt: null,
    };
    await prisma.matchThesisReview.upsert({
      where: { startupId_investorId: { startupId: pair.startupId, investorId: pair.investorId } },
      create: { startupId: pair.startupId, investorId: pair.investorId, ...data },
      update: data,
    });
    queued++;
  }
  if (queued > 0) kickReviewWorker();
  return queued;
}

/** Retoma a fila depois que o servidor inicia (ou reinicia). */
export function resumeMatchReviewWorker(): void {
  kickReviewWorker();
}

function kickReviewWorker(): void {
  if (runtime.running) return;
  runtime.running = true;
  void runQueue()
    .catch((error) => console.error('[conexões] a fila de teses parou', error))
    .finally(() => {
      runtime.running = false;
    });
}

async function runQueue(): Promise<void> {
  for (;;) {
    const staleBefore = new Date(Date.now() - RUNNING_STALE_MS);
    const next = await prisma.matchThesisReview.findFirst({
      where: {
        OR: [
          { status: 'PENDING' },
          { status: 'RUNNING', OR: [{ heartbeatAt: null }, { heartbeatAt: { lt: staleBefore } }] },
        ],
      },
      orderBy: { updatedAt: 'asc' },
      select: { startupId: true, investorId: true, requestedById: true },
    });
    if (!next) return;
    const where = {
      startupId_investorId: { startupId: next.startupId, investorId: next.investorId },
    };
    await prisma.matchThesisReview.update({
      where,
      data: { status: 'RUNNING', heartbeatAt: new Date() },
    });

    const [startup, investor] = await Promise.all([
      getStartupCard(next.startupId),
      getInvestorCard(next.investorId),
    ]);
    if (!startup || !investor) {
      await prisma.matchThesisReview.deleteMany({ where: where.startupId_investorId });
      continue;
    }
    // As fichas podem ter mudado depois do pedido: confere de novo antes de gastar a chamada.
    const inputHash = thesisInputHash(startup, investor);
    const skip = aiSkipReason(evaluateCriteria(startup, investor));
    const run: AiRun = skip
      ? { status: 'failed', error: skip, model: null, input: buildMatchAiInput(startup, investor) }
      : await callThesisAi(startup, investor, next.requestedById);
    await saveThesisReview(startup.id, investor.id, inputHash, run, next.requestedById);
  }
}
