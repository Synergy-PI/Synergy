// Pontuação e ordenação da lista de conexões. Módulo puro, com testes.
//
// O match principal vem das regras: setor e estágio decidem quem entra na lista (eliminatórios) e,
// com a faixa de valor, somam até 80 dos 100 pontos. A IA só acrescenta até 20 pontos, comparando a
// tese do investidor com a descrição da startup, e só para os melhores candidatos.
import type { AiAssessment, MatchFit } from './ai';
import { criteriaGate, type Criterion } from './rules';

export const SCORE_WEIGHTS = { sector: 35, stage: 25, ticket: 20, thesis: 20 } as const;

/** Quantos candidatos da lista recebem a comparação de teses pela IA. */
export const AI_TOP_CANDIDATES = 5;

const FIT_POINTS: Record<MatchFit, number> = { high: 20, medium: 10, low: 0 };

/** Onde o candidato aparece: combina, precisa de informação ou está fora da tese. */
export type CandidateGroup = 'match' | 'needs_info' | 'excluded';

/** Situação da comparação de teses de um par, como a lista a enxerga. */
export type ThesisState =
  | { state: 'not_requested' }
  | { state: 'queued' }
  | { state: 'failed'; error: string }
  | { state: 'done'; assessment: AiAssessment };

export type ScoreBreakdown = {
  sector: number;
  stage: number;
  ticket: number;
  /** `null` enquanto a tese não foi comparada pela IA. */
  thesis: number | null;
  /** Pontos das regras (setor + estágio + faixa), de 0 a 80. */
  rules: number;
  /** Total de 0 a 100; sem a comparação de teses, conta só as regras. */
  total: number;
};

export function groupOf(criteria: readonly Criterion[]): CandidateGroup {
  const gate = criteriaGate(criteria);
  if (gate === 'failed') return 'excluded';
  if (gate === 'missing') return 'needs_info';
  return 'match';
}

function pointsFor(criterion: Criterion | undefined, weight: number): number {
  if (!criterion) return 0;
  if (criterion.status === 'met') return weight;
  // Dado faltando na faixa vale metade: a startup pode estar na faixa, falta confirmar.
  if (criterion.status === 'missing' && criterion.key === 'ticket') return weight / 2;
  return 0;
}

export function scoreCandidate(
  criteria: readonly Criterion[],
  thesis: ThesisState,
): ScoreBreakdown {
  const find = (key: Criterion['key']) => criteria.find((criterion) => criterion.key === key);
  const sector = pointsFor(find('sector'), SCORE_WEIGHTS.sector);
  const stage = pointsFor(find('stage'), SCORE_WEIGHTS.stage);
  const ticket = pointsFor(find('ticket'), SCORE_WEIGHTS.ticket);
  const rules = sector + stage + ticket;
  // Uma divergência entre a ficha e o texto zera a tese até alguém revisar: a ficha não é confiável.
  const thesisPoints =
    thesis.state === 'done'
      ? thesis.assessment.divergences.length > 0
        ? 0
        : FIT_POINTS[thesis.assessment.fit]
      : null;
  return { sector, stage, ticket, thesis: thesisPoints, rules, total: rules + (thesisPoints ?? 0) };
}

/** Aviso curto sobre o candidato, exibido ao lado da pontuação. */
export function candidateFlag(
  criteria: readonly Criterion[],
  thesis: ThesisState,
): { label: string; tone: 'warning' | 'danger' | 'info' } | null {
  const failed = criteria.find((criterion) => criterion.status === 'failed');
  if (failed && failed.key !== 'ticket')
    return { label: `${failed.label} incompatível`, tone: 'danger' };
  const missing = criteria.find((criterion) => criterion.status === 'missing');
  if (missing) return { label: `Falta dado: ${missing.label.toLowerCase()}`, tone: 'warning' };
  if (thesis.state === 'done' && thesis.assessment.divergences.length > 0) {
    return { label: 'Divergência: revisar', tone: 'warning' };
  }
  if (failed) return { label: 'Valor fora da faixa', tone: 'warning' };
  if (thesis.state === 'done' && thesis.assessment.fit === 'low') {
    return { label: 'Tese pouco aderente', tone: 'info' };
  }
  return null;
}

type Rankable = { name: string; score: ScoreBreakdown };

/** Maior total primeiro; empate: mais pontos de regras, depois o nome. */
export function compareCandidates(a: Rankable, b: Rankable): number {
  return (
    b.score.total - a.score.total ||
    b.score.rules - a.score.rules ||
    a.name.localeCompare(b.name, 'pt-BR')
  );
}

/**
 * Pares que merecem a comparação de teses: só os que combinam (setor e estágio atendidos, sem dado
 * faltando), os `AI_TOP_CANDIDATES` com mais pontos de regras. A IA não decide quem entra na lista.
 */
export function pickForThesisReview<T extends Rankable & { group: CandidateGroup }>(
  candidates: readonly T[],
  limit = AI_TOP_CANDIDATES,
): T[] {
  return candidates
    .filter((candidate) => candidate.group === 'match')
    .toSorted((a, b) => b.score.rules - a.score.rules || a.name.localeCompare(b.name, 'pt-BR'))
    .slice(0, limit);
}
