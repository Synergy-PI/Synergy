import { Loader2 } from 'lucide-react';
import { formatCurrency } from '@/lib/format';
import { startupStageLabels } from '@/lib/labels';
import type { MatchCandidate } from '@/lib/matching/board';
import { formatTicketRange, NOT_INFORMED } from '@/lib/matching/rules';
import { SCORE_WEIGHTS } from '@/lib/matching/score';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { OpenAnalysisButton } from './open-analysis-button';

const fitBadge: Record<'high' | 'medium' | 'low', { label: string; variant: BadgeVariant }> = {
  high: { label: 'Tese: aderência alta', variant: 'success' },
  medium: { label: 'Tese: aderência média', variant: 'brand' },
  low: { label: 'Tese: aderência baixa', variant: 'warning' },
};

const flagVariant = { warning: 'warning', danger: 'danger', info: 'default' } as const;

function facts(candidate: MatchCandidate, viewer: 'investor' | 'startup'): string[] {
  if (viewer === 'investor') {
    const { startup } = candidate;
    return [
      startup.nicheName ?? 'Setor não informado',
      startupStageLabels[startup.stage],
      startup.fundingAsk === null
        ? 'Valor buscado não informado'
        : `Busca ${formatCurrency(startup.fundingAsk)}`,
    ];
  }
  const { investor } = candidate;
  return [
    investor.niches.map((niche) => niche.name).join(', ') || 'Setores não informados',
    investor.stages.map((stage) => startupStageLabels[stage]).join(', ') ||
      'Estágios não informados',
    formatTicketRange(investor.ticketMin, investor.ticketMax),
  ];
}

const fitWords = { high: 'alta', medium: 'média', low: 'baixa' } as const;

function thesisAudit(candidate: MatchCandidate): string {
  const { thesis } = candidate;
  if (candidate.group !== 'match')
    return 'Não se aplica: setor ou estágio não atendido, ou falta dado.';
  if (thesis.state === 'done') {
    const { assessment } = thesis;
    if (assessment.divergences.length) {
      return `Aderência ${fitWords[assessment.fit]}, mas com ${assessment.divergences.length} divergência(s) entre a ficha e o texto: não pontua até alguém revisar.`;
    }
    return `Aderência ${fitWords[assessment.fit]}, com ${assessment.arguments.length} argumento(s) citando trechos das fichas.`;
  }
  if (!candidate.aiPicked) return 'Ainda não analisada: fica fora dos 5 melhores pelas regras.';
  if (thesis.state === 'failed') return `Análise indisponível agora: ${thesis.error}`;
  return 'Em análise.';
}

/** A conta da pontuação, critério a critério, com o que cada ficha diz. */
function ScoreAudit({ candidate }: { candidate: MatchCandidate }) {
  const { score } = candidate;
  const points = { sector: score.sector, stage: score.stage, ticket: score.ticket } as const;
  return (
    <div className="space-y-3 text-sm">
      <table className="w-full text-left">
        <thead className="text-xs text-slate-500 uppercase">
          <tr>
            <th className="py-1 pr-3">Critério</th>
            <th className="py-1 pr-3">Pontos</th>
            <th className="py-1">Por quê</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 align-top">
          {candidate.criteria.map((criterion) => (
            <tr key={criterion.key}>
              <td className="py-2 pr-3 font-medium text-slate-900">{criterion.label}</td>
              <td className="py-2 pr-3 whitespace-nowrap">
                {points[criterion.key]}/{SCORE_WEIGHTS[criterion.key]}
              </td>
              <td className="py-2 text-slate-700">
                {criterion.explanation}
                <span className="block text-xs text-slate-500">
                  Startup: {criterion.startupValue} · Investidor: {criterion.investorValue}
                </span>
              </td>
            </tr>
          ))}
          <tr>
            <td className="py-2 pr-3 font-medium text-slate-900">Análise das teses</td>
            <td className="py-2 pr-3 whitespace-nowrap">
              {score.thesis === null ? '—' : score.thesis}/{SCORE_WEIGHTS.thesis}
            </td>
            <td className="py-2 text-slate-700">{thesisAudit(candidate)}</td>
          </tr>
          <tr className="font-semibold text-slate-900">
            <td className="py-2 pr-3">Total</td>
            <td className="py-2 pr-3">{score.total}/100</td>
            <td className="py-2" />
          </tr>
        </tbody>
      </table>
      <p className="text-xs text-slate-500">
        Os critérios vêm das regras; a análise das teses é feita por IA e conferida pelo sistema.
      </p>
    </div>
  );
}

function ThesisLine({ candidate }: { candidate: MatchCandidate }) {
  const { thesis } = candidate;
  if (thesis.state === 'done') {
    const { assessment } = thesis;
    return (
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {assessment.divergences.length ? (
            <Badge variant="warning">Tese não pontua até revisar a divergência</Badge>
          ) : (
            <Badge variant={fitBadge[assessment.fit].variant}>
              {fitBadge[assessment.fit].label}
            </Badge>
          )}
          <span className="text-xs text-slate-500">
            {assessment.arguments.length} argumento(s) com trecho citado
            {assessment.divergences.length
              ? ` · ${assessment.divergences.length} divergência(s)`
              : ''}
          </span>
        </div>
        {assessment.summary ? <p className="text-sm text-slate-700">{assessment.summary}</p> : null}
      </div>
    );
  }
  if (!candidate.aiPicked) {
    return (
      <p className="text-xs text-slate-500">
        Teses ainda não analisadas (fora dos 5 melhores pelas regras). A análise roda ao abrir o
        candidato.
      </p>
    );
  }
  if (thesis.state === 'failed') {
    return (
      <p className="text-xs text-red-700">Análise das teses indisponível agora: {thesis.error}</p>
    );
  }
  return (
    <p className="flex items-center gap-2 text-xs text-brand-700">
      <Loader2 className="size-3.5 animate-spin" aria-hidden /> Analisando as teses...
    </p>
  );
}

/** Um candidato da lista: pontuação com a conta à vista, situação da tese e a ação de abrir. */
export function CandidateCard({
  candidate,
  viewer,
}: {
  candidate: MatchCandidate;
  viewer: 'investor' | 'startup';
}) {
  const { score, flag } = candidate;
  const text = viewer === 'investor' ? candidate.startup.pitch : candidate.investor.thesis;
  return (
    <li
      className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row"
      data-testid="match-candidate"
    >
      <div className="flex shrink-0 flex-row items-baseline gap-1 sm:w-24 sm:flex-col sm:items-center">
        <span className="text-4xl font-bold text-brand-700" data-testid="match-score">
          {score.total}
        </span>
        <span className="text-xs text-slate-500">de 100</span>
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-semibold text-slate-900">{candidate.name}</h3>
          {flag ? <Badge variant={flagVariant[flag.tone]}>{flag.label}</Badge> : null}
        </div>
        <p className="text-sm text-slate-600">{facts(candidate, viewer).join(' · ')}</p>
        {text ? <p className="line-clamp-2 text-sm text-slate-500">{text}</p> : null}
        {candidate.group === 'match' ? <ThesisLine candidate={candidate} /> : null}
        {candidate.group === 'needs_info' ? (
          <p className="text-xs text-amber-800">
            {candidate.criteria
              .filter((criterion) => criterion.status === 'missing')
              .map((criterion) => criterion.explanation)
              .join(' ')}{' '}
            A decisão fica suspensa até completar.
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end sm:self-center">
        <OpenAnalysisButton
          startupId={candidate.startup.id}
          investorId={candidate.investor.id}
          variant={candidate.group === 'match' ? 'primary' : 'outline'}
        />
        <Modal
          trigger="Auditar análise"
          title={`Auditar análise · ${candidate.name}`}
          triggerVariant="ghost"
          data-testid="audit-analysis"
        >
          <ScoreAudit candidate={candidate} />
        </Modal>
      </div>
    </li>
  );
}

/** Linha compacta de quem está fora da tese, com o critério que eliminou. */
export function ExcludedRow({ candidate }: { candidate: MatchCandidate }) {
  const reasons = candidate.criteria
    .filter((criterion) => criterion.status === 'failed' && criterion.key !== 'ticket')
    .map((criterion) => criterion.explanation);
  return (
    <li className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-medium text-slate-900">{candidate.name}</p>
        <p className="text-xs text-slate-500">{reasons.join(' ') || NOT_INFORMED}</p>
      </div>
      <OpenAnalysisButton
        startupId={candidate.startup.id}
        investorId={candidate.investor.id}
        variant="ghost"
        label="Ver motivo"
      />
    </li>
  );
}
