import { describe, expect, it } from 'vitest';
import type { AiAssessment } from './ai';
import { i02, i02Expansion, lume, lumeWithoutAsk } from './fixtures';
import { evaluateCriteria } from './rules';
import {
  candidateFlag,
  compareCandidates,
  groupOf,
  pickForThesisReview,
  scoreCandidate,
  type ThesisState,
} from './score';

const assessment = (fit: AiAssessment['fit'], divergences = 0): AiAssessment => ({
  fit,
  summary: null,
  arguments: [],
  divergences: Array.from({ length: divergences }, () => ({
    text: 'x',
    source: 'startup' as const,
    quote: 'y',
  })),
  questions: [],
  discarded: 0,
});
const done = (fit: AiAssessment['fit'], divergences = 0): ThesisState => ({
  state: 'done',
  assessment: assessment(fit, divergences),
});

describe('scoreCandidate', () => {
  it('compatível: 80 pontos das regras + 20 da tese com aderência alta', () => {
    const score = scoreCandidate(evaluateCriteria(lume, i02), done('high'));
    expect(score).toEqual({ sector: 35, stage: 25, ticket: 20, thesis: 20, rules: 80, total: 100 });
  });

  it('sem a comparação de teses, o total é só das regras', () => {
    const score = scoreCandidate(evaluateCriteria(lume, i02), { state: 'queued' });
    expect(score.thesis).toBeNull();
    expect(score.total).toBe(80);
  });

  it('divergência zera a tese até a revisão', () => {
    expect(scoreCandidate(evaluateCriteria(lume, i02), done('high', 1))).toMatchObject({
      thesis: 0,
      total: 80,
    });
  });

  it('aderência média vale 10 e baixa vale 0', () => {
    expect(scoreCandidate(evaluateCriteria(lume, i02), done('medium')).total).toBe(90);
    expect(scoreCandidate(evaluateCriteria(lume, i02), done('low')).total).toBe(80);
  });

  it('valor fora da faixa: 0 na faixa; sem valor: metade', () => {
    expect(
      scoreCandidate(evaluateCriteria({ ...lume, fundingAsk: 500_000 }, i02), done('high')).total,
    ).toBe(80);
    expect(
      scoreCandidate(evaluateCriteria(lumeWithoutAsk, i02), { state: 'not_requested' }).rules,
    ).toBe(70);
  });

  it('estágio incompatível não pontua o estágio', () => {
    expect(
      scoreCandidate(evaluateCriteria(lume, i02Expansion), { state: 'not_requested' }).stage,
    ).toBe(0);
  });
});

describe('groupOf e candidateFlag', () => {
  it('setor ou estágio que falha tira da lista principal', () => {
    const criteria = evaluateCriteria(lume, i02Expansion);
    expect(groupOf(criteria)).toBe('excluded');
    expect(candidateFlag(criteria, { state: 'not_requested' })?.label).toBe('Estágio incompatível');
  });

  it('dado faltando vai para "precisam de informação"', () => {
    const criteria = evaluateCriteria(lumeWithoutAsk, i02);
    expect(groupOf(criteria)).toBe('needs_info');
    expect(candidateFlag(criteria, { state: 'not_requested' })?.label).toBe(
      'Falta dado: faixa de valor',
    );
  });

  it('valor fora da faixa continua na lista, com aviso', () => {
    const criteria = evaluateCriteria({ ...lume, fundingAsk: 500_000 }, i02);
    expect(groupOf(criteria)).toBe('match');
    expect(candidateFlag(criteria, done('high'))?.label).toBe('Valor fora da faixa');
  });

  it('divergência apontada pela IA vira aviso de revisão', () => {
    expect(candidateFlag(evaluateCriteria(lume, i02), done('high', 1))?.label).toBe(
      'Divergência: revisar',
    );
  });
});

describe('ordenação e escolha para a IA', () => {
  const make = (
    name: string,
    rules: number,
    thesis: number | null,
    group: 'match' | 'excluded' = 'match',
  ) => ({
    name,
    group,
    score: { sector: 0, stage: 0, ticket: 0, thesis, rules, total: rules + (thesis ?? 0) },
  });

  it('ordena pelo total, depois pelas regras, depois pelo nome', () => {
    const list = [make('B', 80, 10), make('A', 80, 10), make('C', 60, 20), make('D', 80, 20)];
    expect(list.toSorted(compareCandidates).map((c) => c.name)).toEqual(['D', 'A', 'B', 'C']);
  });

  it('a IA só olha os que combinam, os melhores pelas regras', () => {
    const list = [
      make('Fora', 80, null, 'excluded'),
      ...['a', 'b', 'c', 'd', 'e', 'f'].map((n, i) => make(n, 80 - i * 5, null)),
    ];
    const picked = pickForThesisReview(list, 5).map((c) => c.name);
    expect(picked).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
});
