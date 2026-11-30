// Etapa final do módulo de conexão: reúne critérios, análise da IA e pendências em um resultado.
// Módulo puro, com testes. A recomendação é uma sugestão: quem decide o contato é sempre uma pessoa.
import type { MatchOutcome } from '@/generated/prisma/enums';
import type { AiAssessment } from './ai';
import {
  criteriaGate,
  investorDisplayName,
  isEliminated,
  missingDataRequest,
  type Criterion,
  type InvestorCard,
  type StartupCard,
} from './rules';

/** Versão do módulo gravada em cada análise, para relacionar os testes à configuração usada. */
export const MATCHING_VERSION = 'conexoes-1.2';

/** O que aconteceu na etapa de IA. */
export type AiRun =
  | { status: 'skipped'; reason: string }
  | { status: 'failed'; error: string; model: string | null; input: string }
  | {
      status: 'done';
      model: string;
      durationMs: number;
      /** Exatamente o que foi enviado à IA (além da instrução fixa MATCH_SYSTEM_PROMPT). */
      input: string;
      assessment: AiAssessment;
    };

/** Consulta a uma fonte externa prevista no fluxo. Nesta versão nenhuma é executada. */
export type ExternalCheck = {
  source: string;
  subject: string;
  purpose: string;
  status: 'planned';
};

export type MatchDecisionSummary = {
  outcome: MatchOutcome;
  /** Frase curta com a saída do módulo ("Sugerir uma conversa inicial"). */
  headline: string;
  /** Por que o módulo chegou a essa saída. */
  reasons: string[];
  /** O que uma pessoa precisa fazer ou conferir antes de decidir. */
  pendencies: string[];
};

/** Tudo o que é gravado em `MatchAnalysis.result`. */
export type MatchResult = {
  startup: StartupCard;
  investor: InvestorCard;
  criteria: Criterion[];
  ai: AiRun;
  decision: MatchDecisionSummary;
  externalChecks: ExternalCheck[];
};

export function aiSkipReason(criteria: readonly Criterion[]): string | null {
  const gate = criteriaGate(criteria);
  if (gate === 'failed') return 'Setor ou estágio incompatível; a IA não precisa ser consultada.';
  if (gate === 'missing')
    return 'Faltam dados nas fichas; a decisão fica suspensa até completá-los.';
  return null;
}

export function decideMatch(
  criteria: readonly Criterion[],
  ai: AiRun,
  investor: Pick<InvestorCard, 'name' | 'company'>,
): MatchDecisionSummary {
  const gate = criteriaGate(criteria);

  if (gate === 'failed') {
    return {
      outcome: 'NOT_RECOMMENDED',
      headline: 'Não recomendar a conexão',
      reasons: criteria
        .filter(isEliminated)
        .map((criterion) => `Critério eliminatório (${criterion.label}): ${criterion.explanation}`),
      pendencies: [],
    };
  }

  if (gate === 'missing') {
    const missing = criteria.filter((criterion) => criterion.status === 'missing');
    return {
      outcome: 'NEEDS_REVIEW',
      headline: 'Decisão suspensa: faltam dados nas fichas',
      reasons: missing.map((criterion) => criterion.explanation),
      pendencies: missing.map(missingDataRequest),
    };
  }

  const met = criteria.map((criterion) => criterion.explanation);
  // Valor fora da faixa não elimina, mas impede a recomendação direta: o investidor decide.
  const outOfRange = criteria.some(
    (criterion) => criterion.key === 'ticket' && criterion.status === 'failed',
  );
  const rangePendency = outOfRange
    ? [
        `O valor buscado está fora da faixa: confirmar com ${investorDisplayName(investor)} se abre exceção.`,
      ]
    : [];

  if (ai.status !== 'done') {
    const why = ai.status === 'failed' ? ai.error : ai.reason;
    return {
      outcome: 'NEEDS_REVIEW',
      headline: 'Revisar manualmente: a análise da IA não foi concluída',
      reasons: [...met, why],
      pendencies: [
        ...rangePendency,
        'Ler a tese do investidor e a descrição da startup e decidir sem a análise da IA.',
      ],
    };
  }

  const { assessment } = ai;
  if (assessment.divergences.length > 0) {
    return {
      outcome: 'NEEDS_REVIEW',
      headline: 'Conflito entre as informações: encaminhar para revisão',
      reasons: [
        ...met,
        ...assessment.divergences.map((divergence) => `Divergência: ${divergence.text}`),
      ],
      pendencies: [
        ...rangePendency,
        ...assessment.divergences.map(
          (divergence) =>
            `Confirmar com ${divergence.source === 'startup' ? 'a startup' : 'o investidor'} qual informação está correta: “${divergence.quote}”.`,
        ),
      ],
    };
  }

  if (assessment.fit === 'low' || assessment.arguments.length === 0) {
    return {
      outcome: 'NEEDS_REVIEW',
      headline: 'Critérios atendidos, mas sem aderência clara à tese',
      reasons: [
        ...met,
        assessment.arguments.length === 0
          ? 'A IA não apresentou argumento sustentado por um trecho das fichas.'
          : 'A IA avaliou a aderência à tese como baixa.',
      ],
      pendencies: [...rangePendency, 'Ler a tese do investidor e decidir se vale a conversa.'],
    };
  }

  if (outOfRange) {
    return {
      outcome: 'NEEDS_REVIEW',
      headline: 'Combina com a tese, mas o valor está fora da faixa',
      reasons: [...met, ...assessment.arguments.map((argument) => argument.text)],
      pendencies: rangePendency,
    };
  }

  return {
    outcome: 'RECOMMENDED',
    headline: 'Sugerir uma conversa inicial',
    reasons: [...met, ...assessment.arguments.map((argument) => argument.text)],
    pendencies: [
      `Confirmar com ${investorDisplayName(investor)} o interesse e a disponibilidade para uma conversa.`,
    ],
  };
}

/** Consultas externas previstas no fluxo (fontes oficiais), ainda não executadas nesta versão. */
export function plannedExternalChecks(
  startup: Pick<StartupCard, 'name'>,
  investor: Pick<InvestorCard, 'name' | 'company'>,
): ExternalCheck[] {
  return [
    {
      source: 'Receita Federal: consulta de CNPJ',
      subject: startup.name,
      purpose:
        'Confirmar a situação cadastral e o quadro de sócios. Prevista: o cadastro ainda não pede o CNPJ.',
      status: 'planned',
    },
    {
      source: 'CVM: consulta de participantes',
      subject: investorDisplayName(investor),
      purpose:
        'Verificar registro apenas se o investidor atuar por gestora ou fundo sujeito a registro. Prevista.',
      status: 'planned',
    },
  ];
}
