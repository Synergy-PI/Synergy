// Critérios da conexão entre uma startup e um investidor: setor, estágio e faixa de valor.
// Módulo puro (sem banco nem rede), com testes. É a etapa "o perfil atende aos critérios?" do fluxo.
// Setor e estágio são eliminatórios (o match principal); a faixa de valor pesa na pontuação e, fora
// dela, vira pendência para o investidor decidir. A IA só é chamada quando setor e estágio passam e
// não falta nenhum dado.
import type { StartupStage } from '@/generated/prisma/enums';
import { formatCurrency } from '@/lib/format';
import { startupStageLabels } from '@/lib/labels';

/** Ficha da startup usada na análise (cópia do perfil no momento da execução). */
export type StartupCard = {
  id: string;
  name: string;
  nicheId: number | null;
  nicheName: string | null;
  stage: StartupStage;
  /** Valor buscado em investimento, em reais. */
  fundingAsk: number | null;
  pitch: string | null;
  description: string | null;
};

/** Ficha do investidor usada na análise (cópia do perfil no momento da execução). */
export type InvestorCard = {
  id: string;
  name: string;
  company: string | null;
  niches: Array<{ id: number; name: string }>;
  stages: StartupStage[];
  ticketMin: number | null;
  ticketMax: number | null;
  thesis: string | null;
};

export type CriterionKey = 'sector' | 'stage' | 'ticket';
/** `met`: atende; `failed`: critério eliminatório falhou; `missing`: falta dado para decidir. */
export type CriterionStatus = 'met' | 'failed' | 'missing';

export type Criterion = {
  key: CriterionKey;
  label: string;
  status: CriterionStatus;
  /** O que a ficha da startup diz (evidência exibida ao revisor). */
  startupValue: string;
  /** O que a ficha do investidor diz. */
  investorValue: string;
  explanation: string;
};

export const NOT_INFORMED = 'Não informado';

export function investorDisplayName(investor: Pick<InvestorCard, 'name' | 'company'>): string {
  return investor.company ? `${investor.name} (${investor.company})` : investor.name;
}

export function formatTicketRange(min: number | null, max: number | null): string {
  if (min !== null && max !== null) return `${formatCurrency(min)} a ${formatCurrency(max)}`;
  if (min !== null) return `a partir de ${formatCurrency(min)}`;
  if (max !== null) return `até ${formatCurrency(max)}`;
  return NOT_INFORMED;
}

function sectorCriterion(startup: StartupCard, investor: InvestorCard): Criterion {
  const base = {
    key: 'sector' as const,
    label: 'Setor',
    startupValue: startup.nicheName ?? NOT_INFORMED,
    investorValue: investor.niches.length
      ? investor.niches.map((niche) => niche.name).join(', ')
      : NOT_INFORMED,
  };
  if (startup.nicheId === null) {
    return { ...base, status: 'missing', explanation: 'A startup não informou o setor.' };
  }
  if (investor.niches.length === 0) {
    return {
      ...base,
      status: 'missing',
      explanation: 'O investidor não informou os setores em que investe.',
    };
  }
  if (investor.niches.some((niche) => niche.id === startup.nicheId)) {
    return {
      ...base,
      status: 'met',
      explanation: `As duas fichas coincidem no setor ${startup.nicheName}.`,
    };
  }
  return {
    ...base,
    status: 'failed',
    explanation: `O investidor não investe no setor da startup (${startup.nicheName}).`,
  };
}

function stageCriterion(startup: StartupCard, investor: InvestorCard): Criterion {
  const stage = startupStageLabels[startup.stage];
  const base = {
    key: 'stage' as const,
    label: 'Estágio',
    startupValue: stage,
    investorValue: investor.stages.length
      ? investor.stages.map((value) => startupStageLabels[value]).join(', ')
      : NOT_INFORMED,
  };
  if (investor.stages.length === 0) {
    return {
      ...base,
      status: 'missing',
      explanation: 'O investidor não informou os estágios que aceita.',
    };
  }
  if (investor.stages.includes(startup.stage)) {
    return {
      ...base,
      status: 'met',
      explanation: `As duas fichas coincidem no estágio (${stage}).`,
    };
  }
  return {
    ...base,
    status: 'failed',
    explanation: `O estágio da startup (${stage}) não está entre os aceitos pelo investidor (${base.investorValue}).`,
  };
}

function ticketCriterion(startup: StartupCard, investor: InvestorCard): Criterion {
  const range = formatTicketRange(investor.ticketMin, investor.ticketMax);
  const base = {
    key: 'ticket' as const,
    label: 'Faixa de valor',
    startupValue: startup.fundingAsk === null ? NOT_INFORMED : formatCurrency(startup.fundingAsk),
    investorValue: range,
  };
  if (startup.fundingAsk === null) {
    return { ...base, status: 'missing', explanation: 'A startup não informou o valor buscado.' };
  }
  if (investor.ticketMin === null && investor.ticketMax === null) {
    return {
      ...base,
      status: 'missing',
      explanation: 'O investidor não informou a faixa de valores em que investe.',
    };
  }
  const ask = startup.fundingAsk;
  if (investor.ticketMin !== null && ask < investor.ticketMin) {
    return {
      ...base,
      status: 'failed',
      explanation: `O valor buscado (${base.startupValue}) está abaixo da faixa do investidor (${range}).`,
    };
  }
  if (investor.ticketMax !== null && ask > investor.ticketMax) {
    return {
      ...base,
      status: 'failed',
      explanation: `O valor buscado (${base.startupValue}) está acima da faixa do investidor (${range}).`,
    };
  }
  return {
    ...base,
    status: 'met',
    explanation: `O valor de ${base.startupValue} está dentro da faixa declarada pelo investidor (${range}).`,
  };
}

/** Aplica os três critérios, sempre na mesma ordem: setor, estágio e faixa de valor. */
export function evaluateCriteria(startup: StartupCard, investor: InvestorCard): Criterion[] {
  return [
    sectorCriterion(startup, investor),
    stageCriterion(startup, investor),
    ticketCriterion(startup, investor),
  ];
}

/** Critérios cuja falha elimina a conexão. A faixa de valor não elimina: só pesa na pontuação. */
export const ELIMINATORY: readonly CriterionKey[] = ['sector', 'stage'];

export function isEliminated(criterion: Criterion): boolean {
  return criterion.status === 'failed' && ELIMINATORY.includes(criterion.key);
}

/** Situação geral: setor ou estágio que falhou elimina; senão, falta de dado suspende a decisão. */
export function criteriaGate(criteria: readonly Criterion[]): CriterionStatus {
  if (criteria.some(isEliminated)) return 'failed';
  if (criteria.some((criterion) => criterion.status === 'missing')) return 'missing';
  return 'met';
}

/** O que pedir para completar cada critério sem dado. */
export function missingDataRequest(criterion: Criterion): string {
  const missingFromStartup = criterion.startupValue === NOT_INFORMED;
  const who = missingFromStartup ? 'à startup' : 'ao investidor';
  const what = {
    sector: missingFromStartup ? 'o setor de atuação' : 'os setores em que investe',
    stage: 'os estágios de startup que aceita',
    ticket: missingFromStartup ? 'o valor buscado' : 'a faixa de valores em que investe',
  }[criterion.key];
  return `Solicitar ${who} ${what} e suspender a decisão sobre o critério "${criterion.label.toLowerCase()}".`;
}
