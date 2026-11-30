'use client';

import { useActionState } from 'react';
import { requestMatchAnalysis } from '@/actions/matching';
import { initialActionState } from '@/lib/action-state';
import { Field } from '@/components/ui/field';
import { FormMessage } from '@/components/ui/form-message';
import { Input, Select } from '@/components/ui/input';
import { SubmitButton } from '@/components/ui/submit-button';

type Option = { id: string; label: string };

type MatchFormProps = {
  startups: Option[];
  investors: Option[];
  /** Quando o usuário é a própria startup (ou o próprio investidor), o lado dele fica fixo. */
  fixedStartup?: Option;
  fixedInvestor?: Option;
};

function PartySelect({
  name,
  label,
  options,
  fixed,
  defaultValue,
  error,
}: {
  name: 'startupId' | 'investorId';
  label: string;
  options: Option[];
  fixed?: Option;
  defaultValue?: string;
  error?: string[];
}) {
  if (fixed) {
    return (
      <Field label={label} htmlFor={name}>
        <input type="hidden" name={name} value={fixed.id} />
        <Input id={name} value={fixed.label} disabled readOnly />
      </Field>
    );
  }
  return (
    <Field label={label} htmlFor={name} error={error} required>
      <Select id={name} name={name} defaultValue={defaultValue ?? ''} data-testid={`match-${name}`}>
        <option value="">Selecione...</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

export function MatchForm({ startups, investors, fixedStartup, fixedInvestor }: MatchFormProps) {
  const [state, action] = useActionState(requestMatchAnalysis, initialActionState);
  return (
    <form action={action} className="space-y-4" noValidate data-testid="match-form">
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <PartySelect
          name="startupId"
          label="Ficha A · Startup"
          options={startups}
          fixed={fixedStartup}
          defaultValue={state.values?.startupId}
          error={state.fieldErrors?.startupId}
        />
        <PartySelect
          name="investorId"
          label="Ficha B · Investidor"
          options={investors}
          fixed={fixedInvestor}
          defaultValue={state.values?.investorId}
          error={state.fieldErrors?.investorId}
        />
      </div>
      <SubmitButton
        data-testid="match-submit"
        pendingText="Analisando... a IA pode levar até um minuto"
      >
        Analisar conexão
      </SubmitButton>
    </form>
  );
}
