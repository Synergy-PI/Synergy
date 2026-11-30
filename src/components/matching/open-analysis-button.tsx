'use client';

import { useActionState } from 'react';
import { requestMatchAnalysis } from '@/actions/matching';
import { initialActionState } from '@/lib/action-state';
import type { ButtonVariant } from '@/components/ui/button';
import { SubmitButton } from '@/components/ui/submit-button';

/** Abre a análise detalhada do par (critérios, IA, resultado) para a pessoa decidir o contato. */
export function OpenAnalysisButton({
  startupId,
  investorId,
  variant = 'primary',
  label = 'Ver análise e decidir',
}: {
  startupId: string;
  investorId: string;
  variant?: ButtonVariant;
  label?: string;
}) {
  const [state, action] = useActionState(requestMatchAnalysis, initialActionState);
  return (
    <form action={action} className="flex flex-col items-start gap-1 sm:items-end">
      <input type="hidden" name="startupId" value={startupId} />
      <input type="hidden" name="investorId" value={investorId} />
      <SubmitButton
        size="sm"
        variant={variant}
        pendingText="Abrindo..."
        data-testid="open-analysis"
      >
        {label}
      </SubmitButton>
      {state.status === 'error' && state.message ? (
        <p className="text-xs text-red-600" role="alert">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
