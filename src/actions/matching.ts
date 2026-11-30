'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { errorState, successState, validationError, type ActionState } from '@/lib/action-state';
import { getCurrentUser, type CurrentUser } from '@/lib/auth/dal';
import { getMatchBoard, pairsToEnqueue } from '@/lib/matching/board';
import { enqueueThesisReviews } from '@/lib/matching/reviews';
import { MatchNotFoundError, runMatchAnalysis } from '@/lib/matching/run';
import { prisma } from '@/lib/prisma';
import { limiters } from '@/lib/rate-limit';
import { matchDecisionSchema, runMatchSchema } from '@/lib/validations/matching';

/** Startup só analisa a própria ficha; investidor, a própria; administrador, qualquer par. */
function canRunPair(user: CurrentUser, startupId: string, investorId: string): string | null {
  if (user.role === 'ADMIN') return null;
  if (user.role === 'STARTUP') {
    return user.startup?.id === startupId ? null : 'Escolha a sua própria startup.';
  }
  if (user.role === 'INVESTOR') {
    return user.investor?.id === investorId ? null : 'Escolha o seu próprio perfil de investidor.';
  }
  return 'Apenas startups e investidores usam as conexões.';
}

/** Executa o módulo de conexão para um par e leva à página do resultado. */
export async function requestMatchAnalysis(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return errorState('Faça login para analisar conexões.');

  const values = {
    startupId: String(formData.get('startupId') ?? ''),
    investorId: String(formData.get('investorId') ?? ''),
  };
  const parsed = runMatchSchema.safeParse(values);
  if (!parsed.success) {
    return validationError(parsed.error, values, 'Escolha a startup e o investidor.');
  }

  const denied = canRunPair(user, parsed.data.startupId, parsed.data.investorId);
  if (denied) return errorState(denied, values);

  if (user.role !== 'ADMIN') {
    const limit = limiters.matchAnalysis.check(user.id);
    if (!limit.allowed) {
      return errorState('Você pediu muitas análises na última hora. Tente mais tarde.', values);
    }
  }

  let analysisId: string;
  try {
    analysisId = await runMatchAnalysis({ ...parsed.data, requestedById: user.id });
  } catch (error) {
    if (error instanceof MatchNotFoundError) {
      return errorState('A startup ou o investidor não existe mais.', values);
    }
    throw error;
  }

  revalidatePath('/app/conexoes');
  redirect(`/app/conexoes/${analysisId}`);
}

/**
 * Pede a comparação de teses dos melhores candidatos da lista de quem está logado. Roda em segundo
 * plano; a tela acompanha pelo banco. Não gasta nada para pares que já têm resultado válido.
 */
export async function requestThesisReviews(): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return errorState('Faça login para ver suas conexões.');
  const viewer =
    user.role === 'INVESTOR' && user.investor
      ? { kind: 'investor' as const, investorId: user.investor.id }
      : user.role === 'STARTUP' && user.startup
        ? { kind: 'startup' as const, startupId: user.startup.id }
        : null;
  if (!viewer) return successState();

  const board = await getMatchBoard(viewer);
  if (!board) return successState();
  const pairs = pairsToEnqueue(board);
  if (pairs.length === 0) return successState();

  const limit = limiters.matchThesis.check(user.id);
  if (!limit.allowed) {
    return errorState('Muitos pedidos de comparação na última hora. Tente mais tarde.');
  }
  await enqueueThesisReviews(pairs, user.id);
  return successState();
}

/** Registra a decisão humana sobre o contato (quem pediu a análise ou um administrador). */
export async function decideMatchContact(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) return errorState('Faça login para registrar a decisão.');

  const parsed = matchDecisionSchema.safeParse({
    analysisId: formData.get('analysisId'),
    decision: formData.get('decision'),
    note: formData.get('note'),
  });
  if (!parsed.success) return validationError(parsed.error);

  const analysis = await prisma.matchAnalysis.findUnique({
    where: { id: parsed.data.analysisId },
    select: { id: true, requestedById: true },
  });
  if (!analysis) return errorState('Análise não encontrada.');
  if (user.role !== 'ADMIN' && analysis.requestedById !== user.id) {
    return errorState('Apenas quem pediu a análise pode registrar a decisão.');
  }

  await prisma.matchAnalysis.update({
    where: { id: analysis.id },
    data: {
      decision: parsed.data.decision,
      decisionNote: parsed.data.note ?? null,
      decidedById: user.id,
      decidedAt: new Date(),
    },
  });

  revalidatePath(`/app/conexoes/${analysis.id}`);
  revalidatePath('/app/conexoes');
  return successState('Decisão registrada.');
}
