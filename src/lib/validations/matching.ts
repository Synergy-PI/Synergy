import { z } from 'zod';
import { StartupStage } from '@/generated/prisma/enums';

/** Estágios aceitos pelo investidor, gravados como JSON em `InvestorProfile.stages`. */
export const investorStagesSchema = z.array(z.enum(StartupStage));

/** Lê `InvestorProfile.stages` com segurança: valor inválido vira lista vazia. */
export function parseInvestorStages(value: unknown): StartupStage[] {
  const parsed = investorStagesSchema.safeParse(value);
  return parsed.success ? [...new Set(parsed.data)] : [];
}

const id = z.string().trim().min(1).max(40);

export const runMatchSchema = z.object({
  startupId: id,
  investorId: id,
});

export const matchDecisionSchema = z.object({
  analysisId: id,
  decision: z.enum(['CONTACT', 'DECLINED'], { error: 'Escolha a decisão' }),
  note: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(500, 'Máximo de 500 caracteres').optional(),
  ),
});
