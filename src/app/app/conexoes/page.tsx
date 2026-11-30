import type { Metadata } from 'next';
import Link from 'next/link';
import { Handshake } from 'lucide-react';
import { requireRole, type CurrentUser } from '@/lib/auth/dal';
import { listMatchAnalyses, listMatchParticipants } from '@/lib/data/matching';
import { formatDateTimeShort } from '@/lib/format';
import { getMatchBoard, type MatchBoard } from '@/lib/matching/board';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { CandidateCard, ExcludedRow } from '@/components/matching/candidate-card';
import { HowItWorks } from '@/components/matching/how-it-works';
import { MatchForm } from '@/components/matching/match-form';
import { DecisionBadge, OutcomeBadge } from '@/components/matching/outcome-badge';
import { ThesisReviewsWatcher } from '@/components/matching/thesis-reviews-watcher';

export const metadata: Metadata = { title: 'Matchmaking' };

function viewerOf(user: CurrentUser) {
  if (user.role === 'INVESTOR' && user.investor) {
    return { kind: 'investor' as const, investorId: user.investor.id };
  }
  if (user.role === 'STARTUP' && user.startup) {
    return { kind: 'startup' as const, startupId: user.startup.id };
  }
  return null;
}

/** Perfil sem os campos que as regras usam: toda a lista ficaria "precisam de informação". */
function missingProfileFields(board: MatchBoard, kind: 'investor' | 'startup'): string[] {
  if (kind === 'investor' && 'stages' in board.self) {
    return [
      board.self.niches.length ? null : 'os setores em que investe',
      board.self.stages.length ? null : 'os estágios que aceita',
      board.self.ticketMin === null && board.self.ticketMax === null ? 'a faixa de ticket' : null,
    ].filter((field): field is string => field !== null);
  }
  if ('stage' in board.self) {
    return [
      board.self.nicheId === null ? 'o setor' : null,
      board.self.fundingAsk === null ? 'o valor buscado' : null,
    ].filter((field): field is string => field !== null);
  }
  return [];
}

async function History({ user }: { user: CurrentUser }) {
  const analyses = await listMatchAnalyses(user.id, user.role === 'ADMIN');
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-slate-900">
        {user.role === 'ADMIN' ? 'Análises registradas' : 'Análises que você abriu'}
      </h2>
      {analyses.length === 0 ? (
        <p className="text-sm text-slate-500">
          Nenhuma ainda. Abra a análise de um candidato para ver as evidências e decidir o contato.
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
          {analyses.map((analysis) => (
            <li key={analysis.id}>
              <Link
                href={`/app/conexoes/${analysis.id}`}
                className="flex flex-col gap-2 p-4 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium text-slate-900">
                    {analysis.startupName} × {analysis.investorName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatDateTimeShort(analysis.createdAt)}
                    {analysis.aiModel ? ` · ${analysis.aiModel}` : ' · sem chamada à IA'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <OutcomeBadge outcome={analysis.outcome} />
                  <DecisionBadge decision={analysis.decision} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function MatchesPage() {
  const user = await requireRole(['STARTUP', 'INVESTOR'], '/app/conexoes');
  const viewer = viewerOf(user);
  const board = viewer ? await getMatchBoard(viewer) : null;

  const header = (
    <>
      <PageHeader
        eyebrow="Investimento"
        title="Matchmaking"
        description={
          viewer?.kind === 'startup'
            ? 'Investidores anjo que combinam com a sua startup, ordenados por pontuação. Quem decide o contato é você.'
            : 'Startups que combinam com a sua tese, ordenadas por pontuação. Quem decide o contato é você.'
        }
        actions={<HowItWorks />}
      />
    </>
  );

  // Administrador: escolhe um par qualquer (para conferir e demonstrar).
  if (!viewer || !board) {
    const participants = await listMatchParticipants();
    return (
      <div className="space-y-8">
        {header}
        <Card>
          <CardHeader>
            <CardTitle>Analisar um par</CardTitle>
            <CardDescription>
              Startups e investidores veem a lista ranqueada; como administrador, escolha o par.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MatchForm startups={participants.startups} investors={participants.investors} />
          </CardContent>
        </Card>
        <History user={user} />
      </div>
    );
  }

  const matches = board.candidates.filter((c) => c.group === 'match');
  const needsInfo = board.candidates.filter((c) => c.group === 'needs_info');
  const excluded = board.candidates.filter((c) => c.group === 'excluded');
  const missing = missingProfileFields(board, viewer.kind);
  const otherSide = viewer.kind === 'investor' ? 'startups' : 'investidores';

  return (
    <div className="space-y-8">
      {header}
      <ThesisReviewsWatcher waiting={board.waiting.length > 0} />

      {missing.length ? (
        <Alert variant="warning" title="Complete o seu perfil para melhorar o match">
          Falta informar {missing.join(', ')}.{' '}
          <Link href="/app/perfil" className="font-medium underline">
            Ir para o perfil
          </Link>
        </Alert>
      ) : null}

      <section className="space-y-3" aria-labelledby="combinam">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="combinam" className="text-lg font-semibold text-slate-900">
            Combinam com você ({matches.length})
          </h2>
          <p className="text-xs text-slate-500">Ordenados pela pontuação.</p>
        </div>
        {matches.length === 0 ? (
          <EmptyState
            icon={Handshake}
            title={`Nenhum par com setor e estágio compatíveis`}
            description={`Assim que houver ${otherSide} no seu setor e estágio, a lista aparece aqui.`}
            action={
              <Link href="/app/perfil" className={buttonVariants({ variant: 'outline' })}>
                Revisar meu perfil
              </Link>
            }
          />
        ) : (
          <ul className="space-y-3">
            {matches.map((candidate) => (
              <CandidateCard
                key={`${candidate.startup.id}-${candidate.investor.id}`}
                candidate={candidate}
                viewer={viewer.kind}
              />
            ))}
          </ul>
        )}
      </section>

      {needsInfo.length ? (
        <section className="space-y-3" aria-labelledby="pendentes">
          <h2 id="pendentes" className="text-lg font-semibold text-slate-900">
            Precisam de informação ({needsInfo.length})
          </h2>
          <ul className="space-y-3">
            {needsInfo.map((candidate) => (
              <CandidateCard
                key={`${candidate.startup.id}-${candidate.investor.id}`}
                candidate={candidate}
                viewer={viewer.kind}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {excluded.length ? (
        <details className="rounded-xl border border-slate-200 bg-white p-4">
          <summary className="cursor-pointer text-sm font-semibold text-slate-900">
            Fora da sua tese ({excluded.length}): setor ou estágio incompatível
          </summary>
          <ul className="mt-2 divide-y divide-slate-100">
            {excluded.map((candidate) => (
              <ExcludedRow
                key={`${candidate.startup.id}-${candidate.investor.id}`}
                candidate={candidate}
              />
            ))}
          </ul>
        </details>
      ) : null}

      <History user={user} />
    </div>
  );
}
