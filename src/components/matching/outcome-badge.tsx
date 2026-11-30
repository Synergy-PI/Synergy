import type { MatchDecision, MatchOutcome } from '@/generated/prisma/enums';
import { matchDecisionLabels, matchOutcomeLabels } from '@/lib/labels';
import { Badge, type BadgeVariant } from '@/components/ui/badge';

const outcomeVariants: Record<MatchOutcome, BadgeVariant> = {
  RECOMMENDED: 'success',
  NOT_RECOMMENDED: 'danger',
  NEEDS_REVIEW: 'warning',
};

const decisionVariants: Record<MatchDecision, BadgeVariant> = {
  PENDING: 'outline',
  CONTACT: 'brand',
  DECLINED: 'default',
};

export function OutcomeBadge({ outcome }: { outcome: MatchOutcome }) {
  return <Badge variant={outcomeVariants[outcome]}>{matchOutcomeLabels[outcome]}</Badge>;
}

export function DecisionBadge({ decision }: { decision: MatchDecision }) {
  return <Badge variant={decisionVariants[decision]}>{matchDecisionLabels[decision]}</Badge>;
}
