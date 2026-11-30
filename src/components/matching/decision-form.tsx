'use client';

import { useActionState } from 'react';
import { decideMatchContact } from '@/actions/matching';
import { initialActionState } from '@/lib/action-state';
import { Field } from '@/components/ui/field';
import { FormMessage } from '@/components/ui/form-message';
import { Textarea } from '@/components/ui/input';
import { SubmitButton } from '@/components/ui/submit-button';

/** Etapa humana: a pessoa revisa as evidências e decide sobre o contato. */
export function DecisionForm({ analysisId }: { analysisId: string }) {
  const [state, action] = useActionState(decideMatchContact, initialActionState);
  return (
    <form action={action} className="space-y-4" noValidate data-testid="match-decision-form">
      <FormMessage state={state} />
      <input type="hidden" name="analysisId" value={analysisId} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">Decisão sobre o contato</legend>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="radio" name="decision" value="CONTACT" className="accent-brand-600" />
          Aprovar o contato
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="radio" name="decision" value="DECLINED" className="accent-brand-600" />
          Descartar o contato
        </label>
        {state.fieldErrors?.decision ? (
          <p className="text-xs font-medium text-red-600" role="alert">
            {state.fieldErrors.decision[0]}
          </p>
        ) : null}
      </fieldset>
      <Field
        label="Justificativa (opcional)"
        htmlFor="note"
        error={state.fieldErrors?.note}
        hint="Ex.: confirmei o estágio com a startup por telefone."
      >
        <Textarea id="note" name="note" rows={3} maxLength={500} className="min-h-[80px]" />
      </Field>
      <SubmitButton pendingText="Registrando...">Registrar decisão</SubmitButton>
    </form>
  );
}
