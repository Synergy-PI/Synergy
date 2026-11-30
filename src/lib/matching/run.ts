// Orquestração da análise detalhada de um par: lê as fichas, aplica as regras, usa a comparação de
// teses em cache (ou chama a IA quando não há), reúne decisão, evidências e pendências e grava tudo
// para a revisão humana.
//
//   fichas → critérios (código) ─┬─ setor/estágio falhou → não recomendar (regra de exclusão)
//                                ├─ falta dado ─────────→ pendência para revisão
//                                └─ atendidos ──────────→ IA compara as teses → conferência dos trechos
//   → resultado com evidências e pendências → pessoa revisa e decide o contato
import 'server-only';
import { getInvestorCard, getStartupCard } from '@/lib/data/matching';
import { prisma } from '@/lib/prisma';
import {
  aiSkipReason,
  decideMatch,
  MATCHING_VERSION,
  plannedExternalChecks,
  type AiRun,
  type MatchResult,
} from './decide';
import { cachedThesisRun, callThesisAi, saveThesisReview, thesisInputHash } from './reviews';
import { evaluateCriteria } from './rules';

export class MatchNotFoundError extends Error {}

/** Executa o fluxo completo para um par startup × investidor e devolve o id da análise gravada. */
export async function runMatchAnalysis(input: {
  startupId: string;
  investorId: string;
  requestedById: string;
}): Promise<string> {
  const [startup, investor] = await Promise.all([
    getStartupCard(input.startupId),
    getInvestorCard(input.investorId),
  ]);
  if (!startup || !investor) throw new MatchNotFoundError();

  const criteria = evaluateCriteria(startup, investor);
  const skip = aiSkipReason(criteria);
  let ai: AiRun;
  if (skip) {
    ai = { status: 'skipped', reason: skip };
  } else {
    const inputHash = thesisInputHash(startup, investor);
    const cached = await cachedThesisRun(startup.id, investor.id, inputHash);
    if (cached) {
      ai = cached;
    } else {
      ai = await callThesisAi(startup, investor, input.requestedById);
      await saveThesisReview(startup.id, investor.id, inputHash, ai, input.requestedById);
    }
  }
  const decision = decideMatch(criteria, ai, investor);

  const result: MatchResult = {
    startup,
    investor,
    criteria,
    ai,
    decision,
    externalChecks: plannedExternalChecks(startup, investor),
  };

  const analysis = await prisma.matchAnalysis.create({
    data: {
      startupId: startup.id,
      investorId: investor.id,
      requestedById: input.requestedById,
      outcome: decision.outcome,
      result,
      aiModel: ai.status === 'skipped' ? null : ai.model,
      version: MATCHING_VERSION,
    },
    select: { id: true },
  });
  return analysis.id;
}
