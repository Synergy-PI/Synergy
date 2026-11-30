import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { requireRole } from '@/lib/auth/dal';
import { getMatchAnalysis } from '@/lib/data/matching';
import { formatCurrency, formatDateTime } from '@/lib/format';
import { startupStageLabels } from '@/lib/labels';
import { MATCH_SYSTEM_PROMPT, type AiEvidence, type MatchFit } from '@/lib/matching/ai';
import { formatTicketRange, NOT_INFORMED, type CriterionStatus } from '@/lib/matching/rules';
import { scoreCandidate } from '@/lib/matching/score';
import { Alert } from '@/components/ui/alert';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DecisionForm } from '@/components/matching/decision-form';
import { DecisionBadge, OutcomeBadge } from '@/components/matching/outcome-badge';

export const metadata: Metadata = { title: 'Análise do match' };

type Props = { params: Promise<{ id: string }> };

const criterionBadge: Record<CriterionStatus, { label: string; variant: BadgeVariant }> = {
  met: { label: 'Atende', variant: 'success' },
  failed: { label: 'Eliminatório', variant: 'danger' },
  missing: { label: 'Falta dado', variant: 'warning' },
};

const fitLabels: Record<MatchFit, { label: string; variant: BadgeVariant }> = {
  high: { label: 'Aderência alta', variant: 'success' },
  medium: { label: 'Aderência média', variant: 'brand' },
  low: { label: 'Aderência baixa', variant: 'warning' },
};

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <section className="space-y-3" aria-labelledby={`etapa-${number}`}>
      <h2 id={`etapa-${number}`} className="flex items-center gap-2 text-lg font-semibold">
        <span className="flex size-7 items-center justify-center rounded-full bg-brand-600 text-sm text-white">
          {number}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid grid-cols-[8rem_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="whitespace-pre-line text-slate-900">{value}</dd>
    </div>
  );
}

function EvidenceList({ items, tone }: { items: AiEvidence[]; tone: 'argument' | 'divergence' }) {
  return (
    <ul className="space-y-3">
      {items.map((item, index) => (
        <li
          key={index}
          className={
            tone === 'divergence'
              ? 'rounded-lg border border-amber-200 bg-amber-50 p-3'
              : 'rounded-lg border border-slate-200 p-3'
          }
        >
          <p className="text-sm text-slate-900">{item.text}</p>
          <blockquote className="mt-2 border-l-2 border-brand-400 pl-3 text-sm text-slate-600 italic">
            “{item.quote}”
            <span className="ml-2 text-xs not-italic text-slate-500">
              {item.source === 'startup'
                ? 'Ficha A · pitch/descrição'
                : 'Ficha B · tese de investimento'}
            </span>
          </blockquote>
        </li>
      ))}
    </ul>
  );
}

export default async function MatchAnalysisPage({ params }: Props) {
  const { id } = await params;
  const user = await requireRole(['STARTUP', 'INVESTOR'], `/app/conexoes/${id}`);
  const analysis = await getMatchAnalysis(id);
  if (!analysis || (user.role !== 'ADMIN' && analysis.requestedById !== user.id)) notFound();

  const { startup, investor, criteria, ai, decision, externalChecks } = analysis.result;
  const score = scoreCandidate(
    criteria,
    ai.status === 'done'
      ? { state: 'done', assessment: ai.assessment }
      : { state: 'not_requested' },
  );

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <Link
          href="/app/conexoes"
          className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden /> Matchmaking
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {startup.name} × {investor.company ?? investor.name}
            </h1>
            <p className="text-sm text-slate-500">
              Versão {analysis.version} · {formatDateTime(analysis.createdAt)} · pedida por{' '}
              {analysis.requestedBy.name}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <OutcomeBadge outcome={analysis.outcome} />
            <DecisionBadge decision={analysis.decision} />
          </div>
        </div>
      </div>

      <Step number={1} title="Entrada: as fichas usadas">
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Ficha A · {startup.name}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-slate-100">
                <Row label="Setor" value={startup.nicheName ?? NOT_INFORMED} />
                <Row label="Estágio" value={startupStageLabels[startup.stage]} />
                <Row
                  label="Valor buscado"
                  value={
                    startup.fundingAsk === null ? NOT_INFORMED : formatCurrency(startup.fundingAsk)
                  }
                />
                <Row label="Pitch" value={startup.pitch || NOT_INFORMED} />
                <Row label="Descrição" value={startup.description || NOT_INFORMED} />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Ficha B · {investor.name}
                {investor.company ? ` (${investor.company})` : ''}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y divide-slate-100">
                <Row
                  label="Setores"
                  value={investor.niches.map((niche) => niche.name).join(', ') || NOT_INFORMED}
                />
                <Row
                  label="Estágios"
                  value={
                    investor.stages.map((stage) => startupStageLabels[stage]).join(', ') ||
                    NOT_INFORMED
                  }
                />
                <Row
                  label="Faixa"
                  value={formatTicketRange(investor.ticketMin, investor.ticketMax)}
                />
                <Row label="Tese" value={investor.thesis || NOT_INFORMED} />
              </dl>
            </CardContent>
          </Card>
        </div>
      </Step>

      <Step number={2} title="Verificação: regras aplicadas pelo sistema">
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-2">Critério</th>
                <th className="px-4 py-2">Ficha A</th>
                <th className="px-4 py-2">Ficha B</th>
                <th className="px-4 py-2">Resultado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {criteria.map((criterion) => (
                <tr key={criterion.key} className="align-top">
                  <td className="px-4 py-3 font-medium text-slate-900">{criterion.label}</td>
                  <td className="px-4 py-3">{criterion.startupValue}</td>
                  <td className="px-4 py-3">{criterion.investorValue}</td>
                  <td className="px-4 py-3">
                    <Badge variant={criterionBadge[criterion.status].variant}>
                      {criterionBadge[criterion.status].label}
                    </Badge>
                    <p className="mt-1 text-xs text-slate-600">{criterion.explanation}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Step>

      <Step number={3} title="Análise das teses">
        {ai.status === 'skipped' ? (
          <Alert variant="info" title="As teses não foram analisadas">
            {ai.reason}
          </Alert>
        ) : ai.status === 'failed' ? (
          <Alert variant="error" title="A análise das teses não foi concluída">
            {ai.error}
          </Alert>
        ) : (
          <Card>
            <CardContent className="space-y-5 pt-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={fitLabels[ai.assessment.fit].variant}>
                  {fitLabels[ai.assessment.fit].label}
                </Badge>
                <span className="text-xs text-slate-500">
                  {ai.model} · {(ai.durationMs / 1000).toFixed(1)} s
                </span>
              </div>
              {ai.assessment.summary ? (
                <p className="text-sm text-slate-800">{ai.assessment.summary}</p>
              ) : null}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Argumentos e o trecho que os sustenta
                </h3>
                {ai.assessment.arguments.length ? (
                  <EvidenceList items={ai.assessment.arguments} tone="argument" />
                ) : (
                  <p className="text-sm text-slate-500">Nenhum argumento com trecho conferido.</p>
                )}
              </div>
              {ai.assessment.divergences.length ? (
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-amber-900">Divergências encontradas</h3>
                  <EvidenceList items={ai.assessment.divergences} tone="divergence" />
                </div>
              ) : null}
              {ai.assessment.questions.length ? (
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Perguntas sugeridas antes do contato
                  </h3>
                  <ul className="list-disc pl-5 text-sm text-slate-700">
                    {ai.assessment.questions.map((question) => (
                      <li key={question}>{question}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <p className="text-xs text-slate-500">
                Conferência automática: {ai.assessment.discarded} afirmação(ões) da IA
                descartada(s). Só é aceito o argumento que cita um trecho literal e curto das
                fichas, explica com palavras próprias e não traz número ausente das fichas.
              </p>
            </CardContent>
          </Card>
        )}
        {ai.status !== 'skipped' ? (
          <details className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
            <summary className="cursor-pointer font-medium text-slate-700">
              O que a IA recebeu (instrução e dados)
            </summary>
            <pre className="mt-3 max-h-72 overflow-auto rounded bg-slate-50 p-3 text-xs whitespace-pre-wrap">
              {MATCH_SYSTEM_PROMPT}
            </pre>
            <pre className="mt-3 max-h-72 overflow-auto rounded bg-slate-50 p-3 text-xs whitespace-pre-wrap">
              {JSON.stringify(JSON.parse(ai.input || '{}'), null, 2)}
            </pre>
          </details>
        ) : null}
      </Step>

      <Step number={4} title="Resultado: decisão sugerida, evidências e pendências">
        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="flex flex-wrap items-center gap-2">
              <OutcomeBadge outcome={decision.outcome} />
              <p className="text-base font-semibold text-slate-900">{decision.headline}</p>
            </div>
            <p className="text-sm text-slate-700" data-testid="analysis-score">
              Pontuação: <span className="font-semibold">{score.total} de 100</span> (setor{' '}
              {score.sector} + estágio {score.stage} + faixa {score.ticket} + tese{' '}
              {score.thesis === null ? 'não comparada' : score.thesis})
            </p>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Por quê</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
                {decision.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
            {decision.pendencies.length ? (
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Pendências</h3>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
                  {decision.pendencies.map((pendency) => (
                    <li key={pendency}>{pendency}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Consultas externas previstas</h3>
              <ul className="mt-1 space-y-1 text-sm text-slate-700">
                {externalChecks.map((check) => (
                  <li key={check.source}>
                    <Badge variant="outline">Prevista · não consultada</Badge>{' '}
                    <span className="font-medium">{check.source}</span> ({check.subject}):{' '}
                    {check.purpose}
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      </Step>

      <Step number={5} title="Decisão humana: revisar e decidir sobre o contato">
        <Card>
          <CardContent className="pt-6">
            {analysis.decision === 'PENDING' ? (
              <DecisionForm analysisId={analysis.id} />
            ) : (
              <div className="space-y-1 text-sm">
                <DecisionBadge decision={analysis.decision} />
                <p className="text-slate-700">
                  Registrada por {analysis.decidedBy?.name ?? 'usuário removido'}
                  {analysis.decidedAt ? ` em ${formatDateTime(analysis.decidedAt)}` : ''}.
                </p>
                {analysis.decisionNote ? (
                  <p className="text-slate-600">Justificativa: {analysis.decisionNote}</p>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      </Step>
    </div>
  );
}
