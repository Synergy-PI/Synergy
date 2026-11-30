// Leituras do módulo de conexões (startup × investidor).
import 'server-only';
import type { Prisma } from '@/generated/prisma/client';
import type { MatchDecision, MatchOutcome } from '@/generated/prisma/enums';
import type { MatchResult } from '@/lib/matching/decide';
import type { InvestorCard, StartupCard } from '@/lib/matching/rules';
import { prisma } from '@/lib/prisma';
import { parseInvestorStages } from '@/lib/validations/matching';

const startupCardSelect = {
  id: true,
  name: true,
  nicheId: true,
  niche: { select: { name: true } },
  stage: true,
  fundingAsk: true,
  pitch: true,
  description: true,
} as const;

const investorCardSelect = {
  id: true,
  company: true,
  thesis: true,
  ticketMin: true,
  ticketMax: true,
  stages: true,
  niches: { select: { id: true, name: true }, orderBy: { name: 'asc' } },
  user: { select: { name: true } },
} as const;

type StartupRow = Prisma.StartupProfileGetPayload<{ select: typeof startupCardSelect }>;
type InvestorRow = Prisma.InvestorProfileGetPayload<{ select: typeof investorCardSelect }>;

function toStartupCard({ niche, ...rest }: StartupRow): StartupCard {
  return { ...rest, nicheName: niche?.name ?? null };
}

function toInvestorCard({ user, stages, ...rest }: InvestorRow): InvestorCard {
  return { ...rest, name: user.name, stages: parseInvestorStages(stages) };
}

/** Ficha da startup no formato usado pelo módulo. */
export async function getStartupCard(startupId: string): Promise<StartupCard | null> {
  const row = await prisma.startupProfile.findUnique({
    where: { id: startupId },
    select: startupCardSelect,
  });
  return row ? toStartupCard(row) : null;
}

/** Ficha do investidor no formato usado pelo módulo. */
export async function getInvestorCard(investorId: string): Promise<InvestorCard | null> {
  const row = await prisma.investorProfile.findUnique({
    where: { id: investorId },
    select: investorCardSelect,
  });
  return row ? toInvestorCard(row) : null;
}

/** Todas as fichas de startup, para a lista de conexões de um investidor. */
export async function listStartupCards(): Promise<StartupCard[]> {
  const rows = await prisma.startupProfile.findMany({
    orderBy: { name: 'asc' },
    select: startupCardSelect,
  });
  return rows.map(toStartupCard);
}

/** Todas as fichas de investidor, para a lista de conexões de uma startup. */
export async function listInvestorCards(): Promise<InvestorCard[]> {
  const rows = await prisma.investorProfile.findMany({
    orderBy: { user: { name: 'asc' } },
    select: investorCardSelect,
  });
  return rows.map(toInvestorCard);
}

/** Startups e investidores que podem ser escolhidos no formulário de nova análise. */
export async function listMatchParticipants() {
  const [startups, investors] = await Promise.all([
    prisma.startupProfile.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, niche: { select: { name: true } } },
    }),
    prisma.investorProfile.findMany({
      orderBy: { user: { name: 'asc' } },
      select: { id: true, company: true, user: { select: { name: true } } },
    }),
  ]);
  return {
    startups: startups.map((startup) => ({
      id: startup.id,
      label: startup.niche ? `${startup.name} · ${startup.niche.name}` : startup.name,
    })),
    investors: investors.map((investor) => ({
      id: investor.id,
      label: investor.company ? `${investor.user.name} · ${investor.company}` : investor.user.name,
    })),
  };
}

export type MatchAnalysisListItem = {
  id: string;
  startupName: string;
  investorName: string;
  outcome: MatchOutcome;
  decision: MatchDecision;
  aiModel: string | null;
  createdAt: Date;
};

/** Análises recentes: as pedidas pelo usuário, ou todas para o administrador. */
export async function listMatchAnalyses(
  userId: string,
  isAdmin: boolean,
): Promise<MatchAnalysisListItem[]> {
  const rows = await prisma.matchAnalysis.findMany({
    where: isAdmin ? {} : { requestedById: userId },
    orderBy: { createdAt: 'desc' },
    take: 30,
    select: {
      id: true,
      outcome: true,
      decision: true,
      aiModel: true,
      createdAt: true,
      startup: { select: { name: true } },
      investor: { select: { company: true, user: { select: { name: true } } } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    startupName: row.startup.name,
    investorName: row.investor.company
      ? `${row.investor.user.name} (${row.investor.company})`
      : row.investor.user.name,
    outcome: row.outcome,
    decision: row.decision,
    aiModel: row.aiModel,
    createdAt: row.createdAt,
  }));
}

export async function getMatchAnalysis(id: string) {
  const row = await prisma.matchAnalysis.findUnique({
    where: { id },
    select: {
      id: true,
      requestedById: true,
      requestedBy: { select: { name: true } },
      outcome: true,
      result: true,
      aiModel: true,
      version: true,
      decision: true,
      decisionNote: true,
      decidedAt: true,
      decidedBy: { select: { name: true } },
      createdAt: true,
    },
  });
  if (!row) return null;
  return { ...row, result: row.result as unknown as MatchResult };
}
