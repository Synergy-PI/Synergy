'use client';

import { useActionState } from 'react';
import {
  updateAccount,
  updateInvestorProfile,
  updateProfessionalProfile,
  updateStartupProfile,
} from '@/actions/profile';
import type { StartupStage } from '@/generated/prisma/enums';
import { initialActionState } from '@/lib/action-state';
import { startupStageLabels, toOptions } from '@/lib/labels';
import { Field } from '@/components/ui/field';
import { FormMessage } from '@/components/ui/form-message';
import { Checkbox, Input, Select, Textarea } from '@/components/ui/input';
import { SubmitButton } from '@/components/ui/submit-button';

export function AccountForm({ name, email }: { name: string; email: string }) {
  const [state, action] = useActionState(updateAccount, initialActionState);
  return (
    <form data-testid="account-profile-form" action={action} className="space-y-4" noValidate>
      <FormMessage state={state} />
      <Field label="Nome" htmlFor="name" error={state.fieldErrors?.name} required>
        <Input
          data-testid="account-name"
          id="name"
          name="name"
          defaultValue={state.values?.name ?? name}
          required
        />
      </Field>
      <Field
        label="E-mail"
        htmlFor="email"
        hint="A troca de e-mail e senha está no backlog do produto."
      >
        <Input data-testid="account-email" id="email" value={email} disabled readOnly />
      </Field>
      <SubmitButton data-testid="account-submit" pendingText="Salvando...">
        Salvar conta
      </SubmitButton>
    </form>
  );
}

export type StartupFormValues = {
  name: string;
  pitch: string | null;
  description: string | null;
  website: string | null;
  city: string | null;
  stage: StartupStage;
  nicheId: number | null;
  fundingAsk: number | null;
};

export function StartupProfileForm({
  profile,
  niches,
}: {
  profile: StartupFormValues;
  niches: Array<{ id: number; name: string }>;
}) {
  const [state, action] = useActionState(updateStartupProfile, initialActionState);
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  return (
    <form data-testid="startup-profile-form" action={action} className="space-y-4" noValidate>
      <FormMessage state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome da startup" htmlFor="startup-name" error={e.name} required>
          <Input
            data-testid="startup-name"
            id="startup-name"
            name="name"
            defaultValue={v.name ?? profile.name}
            required
          />
        </Field>
        <Field label="Nicho de mercado" htmlFor="nicheId" error={e.nicheId}>
          <Select
            data-testid="startup-niche"
            id="nicheId"
            name="nicheId"
            defaultValue={v.nicheId ?? profile.nicheId?.toString() ?? ''}
          >
            <option value="">Selecione...</option>
            {niches.map((niche) => (
              <option key={niche.id} value={niche.id}>
                {niche.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Estágio" htmlFor="stage" error={e.stage} required>
          <Select
            data-testid="startup-stage"
            id="stage"
            name="stage"
            defaultValue={v.stage ?? profile.stage}
          >
            {toOptions(startupStageLabels).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Cidade" htmlFor="city" error={e.city}>
          <Input
            data-testid="startup-city"
            id="city"
            name="city"
            defaultValue={v.city ?? profile.city ?? ''}
            placeholder="Ex.: Curitiba/PR"
          />
        </Field>
        <Field
          label="Valor buscado em investimento (R$)"
          htmlFor="fundingAsk"
          error={e.fundingAsk}
          hint="Usado no matchmaking para comparar com a faixa dos investidores."
        >
          <Input
            data-testid="startup-funding-ask"
            id="fundingAsk"
            name="fundingAsk"
            type="number"
            min={0}
            step={1000}
            defaultValue={v.fundingAsk ?? profile.fundingAsk ?? ''}
          />
        </Field>
      </div>
      <Field label="Site" htmlFor="website" error={e.website}>
        <Input
          data-testid="startup-website"
          id="website"
          name="website"
          type="url"
          placeholder="https://"
          defaultValue={v.website ?? profile.website ?? ''}
        />
      </Field>
      <Field
        label="Pitch em uma frase"
        htmlFor="pitch"
        error={e.pitch}
        hint="Até 280 caracteres. Aparece nas vagas e eventos."
      >
        <Input
          data-testid="startup-pitch"
          id="pitch"
          name="pitch"
          maxLength={280}
          defaultValue={v.pitch ?? profile.pitch ?? ''}
        />
      </Field>
      <Field label="Descrição" htmlFor="description" error={e.description}>
        <Textarea
          data-testid="startup-description"
          id="description"
          name="description"
          rows={6}
          defaultValue={v.description ?? profile.description ?? ''}
        />
      </Field>
      <SubmitButton data-testid="startup-submit" pendingText="Salvando...">
        Salvar perfil da startup
      </SubmitButton>
    </form>
  );
}

export type InvestorFormValues = {
  company: string | null;
  thesis: string | null;
  ticketMin: number | null;
  ticketMax: number | null;
  linkedin: string | null;
  nicheIds: number[];
  stages: StartupStage[];
};

export function InvestorProfileForm({
  profile,
  niches,
}: {
  profile: InvestorFormValues;
  niches: Array<{ id: number; name: string }>;
}) {
  const [state, action] = useActionState(updateInvestorProfile, initialActionState);
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  return (
    <form data-testid="investor-profile-form" action={action} className="space-y-4" noValidate>
      <FormMessage state={state} />
      <Field label="Empresa ou fundo" htmlFor="company" error={e.company}>
        <Input
          data-testid="investor-company"
          id="company"
          name="company"
          defaultValue={v.company ?? profile.company ?? ''}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Ticket mínimo (R$)" htmlFor="ticketMin" error={e.ticketMin}>
          <Input
            data-testid="investor-ticket-min"
            id="ticketMin"
            name="ticketMin"
            type="number"
            min={0}
            step={1000}
            defaultValue={v.ticketMin ?? profile.ticketMin ?? ''}
          />
        </Field>
        <Field label="Ticket máximo (R$)" htmlFor="ticketMax" error={e.ticketMax}>
          <Input
            data-testid="investor-ticket-max"
            id="ticketMax"
            name="ticketMax"
            type="number"
            min={0}
            step={1000}
            defaultValue={v.ticketMax ?? profile.ticketMax ?? ''}
          />
        </Field>
      </div>
      <Field label="LinkedIn" htmlFor="linkedin" error={e.linkedin}>
        <Input
          data-testid="investor-linkedin"
          id="linkedin"
          name="linkedin"
          type="url"
          placeholder="https://linkedin.com/in/..."
          defaultValue={v.linkedin ?? profile.linkedin ?? ''}
        />
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">Setores em que investe</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {niches.map((niche) => (
            <label key={niche.id} className="flex items-center gap-2 text-sm text-slate-700">
              <Checkbox
                name="nicheIds"
                value={niche.id}
                defaultChecked={profile.nicheIds.includes(niche.id)}
              />
              {niche.name}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">Estágios que aceita</legend>
        <div className="flex flex-wrap gap-4">
          {toOptions(startupStageLabels).map((option) => (
            <label key={option.value} className="flex items-center gap-2 text-sm text-slate-700">
              <Checkbox
                name="stages"
                value={option.value}
                defaultChecked={profile.stages.includes(option.value)}
              />
              {option.label}
            </label>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          Setor e estágio definem o match com startups; a faixa de ticket entra na pontuação.
        </p>
      </fieldset>
      <Field
        label="Tese de investimento"
        htmlFor="thesis"
        error={e.thesis}
        hint="Setores, estágios e perfis de startup que interessam."
      >
        <Textarea
          data-testid="investor-thesis"
          id="thesis"
          name="thesis"
          rows={5}
          defaultValue={v.thesis ?? profile.thesis ?? ''}
        />
      </Field>
      <SubmitButton data-testid="investor-submit" pendingText="Salvando...">
        Salvar perfil de investidor
      </SubmitButton>
    </form>
  );
}

export type ProfessionalFormValues = {
  headline: string | null;
  bio: string | null;
  skills: string | null;
  linkedin: string | null;
  portfolio: string | null;
  availableForFreelance: boolean;
};

export function ProfessionalProfileForm({ profile }: { profile: ProfessionalFormValues }) {
  const [state, action] = useActionState(updateProfessionalProfile, initialActionState);
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  return (
    <form data-testid="professional-profile-form" action={action} className="space-y-4" noValidate>
      <FormMessage state={state} />
      <Field label="Título profissional" htmlFor="headline" error={e.headline}>
        <Input
          data-testid="professional-headline"
          id="headline"
          name="headline"
          defaultValue={v.headline ?? profile.headline ?? ''}
          placeholder="Ex.: Desenvolvedora full stack"
        />
      </Field>
      <Field
        label="Habilidades"
        htmlFor="skills"
        error={e.skills}
        hint="Separe por vírgula. Ex.: React, Node.js, SQL"
      >
        <Input
          data-testid="professional-skills"
          id="skills"
          name="skills"
          defaultValue={v.skills ?? profile.skills ?? ''}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="LinkedIn" htmlFor="linkedin" error={e.linkedin}>
          <Input
            data-testid="professional-linkedin"
            id="linkedin"
            name="linkedin"
            type="url"
            placeholder="https://"
            defaultValue={v.linkedin ?? profile.linkedin ?? ''}
          />
        </Field>
        <Field label="Portfólio / GitHub" htmlFor="portfolio" error={e.portfolio}>
          <Input
            data-testid="professional-portfolio"
            id="portfolio"
            name="portfolio"
            type="url"
            placeholder="https://"
            defaultValue={v.portfolio ?? profile.portfolio ?? ''}
          />
        </Field>
      </div>
      <Field label="Sobre você" htmlFor="bio" error={e.bio}>
        <Textarea
          data-testid="professional-bio"
          id="bio"
          name="bio"
          rows={5}
          defaultValue={v.bio ?? profile.bio ?? ''}
        />
      </Field>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <Checkbox
          data-testid="professional-freelance"
          name="availableForFreelance"
          defaultChecked={
            v.availableForFreelance
              ? v.availableForFreelance === 'on'
              : profile.availableForFreelance
          }
        />
        Disponível para projetos freelancer
      </label>
      <SubmitButton data-testid="professional-submit" pendingText="Salvando...">
        Salvar perfil profissional
      </SubmitButton>
    </form>
  );
}
