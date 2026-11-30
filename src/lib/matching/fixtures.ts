// Fichas fictícias do enunciado (Lume Criativo × Investidor I02), usadas nos testes do módulo de conexão.
// As mesmas fichas são criadas pelo seed para a demonstração (prisma/seed.ts).
import type { InvestorCard, StartupCard } from './rules';

const CREATIVE_ECONOMY = { id: 13, name: 'Economia criativa' };

export const lume: StartupCard = {
  id: 'startup-lume',
  name: 'Lume Criativo',
  nicheId: CREATIVE_ECONOMY.id,
  nicheName: CREATIVE_ECONOMY.name,
  stage: 'VALIDATION',
  fundingAsk: 120_000,
  pitch: 'Software de gestão de projetos e prestação de contas para produtoras culturais.',
  description:
    'Criamos software para produtoras culturais organizarem projetos aprovados em leis de incentivo, cronogramas e prestação de contas. Estamos em validação comercial com 6 produtoras pagantes em Recife.',
};

export const i02: InvestorCard = {
  id: 'investor-i02',
  name: 'Investidor I02',
  company: null,
  niches: [CREATIVE_ECONOMY],
  stages: ['VALIDATION'],
  ticketMin: 100_000,
  ticketMax: 200_000,
  thesis:
    'Invisto de R$ 100 mil a R$ 200 mil em startups de economia criativa na fase de validação, com preferência por software que profissionalize a gestão de produtoras e espaços culturais.',
};

/** Cenário incompatível: I02 passa a aceitar apenas empresas em expansão. */
export const i02Expansion: InvestorCard = {
  ...i02,
  id: 'investor-i02-expansao',
  name: 'Investidor I02 (expansão)',
  stages: ['SCALE'],
  thesis:
    'Invisto de R$ 100 mil a R$ 200 mil em startups de economia criativa em expansão, que já tenham receita recorrente.',
};

/** Cenário contraditório: a ficha diz "validação", o documento da startup diz "ideação". */
export const lumeContradictory: StartupCard = {
  ...lume,
  id: 'startup-lume-ideacao',
  name: 'Lume Criativo (documento divergente)',
  description:
    'Criamos software para produtoras culturais organizarem projetos aprovados em leis de incentivo, cronogramas e prestação de contas. A empresa ainda está na fase de ideação: o produto não foi testado com clientes.',
};

/** Cenário insuficiente: o valor solicitado foi retirado da ficha A. */
export const lumeWithoutAsk: StartupCard = {
  ...lume,
  id: 'startup-lume-sem-valor',
  name: 'Lume Criativo (sem valor)',
  fundingAsk: null,
};
