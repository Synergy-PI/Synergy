import type { Metadata } from 'next';
import { aiKeySource, getUserAiKeyInfo } from '@/lib/ai/keys';
import { requireUser } from '@/lib/auth/dal';
import { listNiches } from '@/lib/data/niches';
import { parseInvestorStages } from '@/lib/validations/matching';
import { prisma } from '@/lib/prisma';
import { formatDate } from '@/lib/format';
import { roleLabels } from '@/lib/labels';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { PlanBadge } from '@/components/ui/plan-badge';
import { AiKeyForm } from './ai-key-form';
import {
  AccountForm,
  InvestorProfileForm,
  ProfessionalProfileForm,
  StartupProfileForm,
} from './profile-forms';

export const metadata: Metadata = { title: 'Meu perfil' };

export default async function ProfilePage() {
  const user = await requireUser('/app/perfil');

  const [startup, investor, professional, niches] = await Promise.all([
    user.startup
      ? prisma.startupProfile.findUnique({
          where: { id: user.startup.id },
          select: {
            name: true,
            pitch: true,
            description: true,
            website: true,
            city: true,
            stage: true,
            nicheId: true,
            fundingAsk: true,
          },
        })
      : null,
    user.investor
      ? prisma.investorProfile.findUnique({
          where: { id: user.investor.id },
          select: {
            company: true,
            thesis: true,
            ticketMin: true,
            ticketMax: true,
            linkedin: true,
            stages: true,
            niches: { select: { id: true } },
          },
        })
      : null,
    user.professional
      ? prisma.professionalProfile.findUnique({
          where: { id: user.professional.id },
          select: {
            headline: true,
            bio: true,
            skills: true,
            linkedin: true,
            portfolio: true,
            availableForFreelance: true,
          },
        })
      : null,
    user.startup || user.investor ? listNiches() : Promise.resolve([]),
  ]);

  // Todo tipo de conta pode cadastrar a própria chave; o texto mostra onde ela é usada para cada um.
  const [aiKey, aiSource] = await Promise.all([getUserAiKeyInfo(user.id), aiKeySource(user.id)]);
  const aiUses = [
    ...(user.role === 'STARTUP' || user.role === 'ADMIN'
      ? ['Licitações: organiza os requisitos de cada edital que você abrir.']
      : []),
    ...(user.role === 'STARTUP' || user.role === 'INVESTOR'
      ? ['Matchmaking: compara a tese do investidor com o pitch e a descrição da startup.']
      : []),
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Conta"
        title="Meu perfil"
        description={`Membro desde ${formatDate(user.createdAt)}.`}
        actions={
          <>
            <Badge variant="brand">{roleLabels[user.role]}</Badge>
            <PlanBadge plan={user.plan} />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.5fr]">
        <Card className="self-start">
          <CardHeader>
            <CardTitle>Dados da conta</CardTitle>
            <CardDescription>Como você aparece para a comunidade.</CardDescription>
          </CardHeader>
          <CardContent>
            <AccountForm name={user.name} email={user.email} />
          </CardContent>
        </Card>

        {startup ? (
          <Card>
            <CardHeader>
              <CardTitle>Perfil da startup</CardTitle>
              <CardDescription>
                Essas informações aparecem nas suas vagas e inscrições em eventos.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <StartupProfileForm profile={startup} niches={niches} />
            </CardContent>
          </Card>
        ) : null}

        {investor ? (
          <Card>
            <CardHeader>
              <CardTitle>Perfil de investidor anjo</CardTitle>
              <CardDescription>
                Ajuda as startups a entenderem sua tese antes de abordá-lo em eventos.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <InvestorProfileForm
                profile={{
                  ...investor,
                  nicheIds: investor.niches.map((niche) => niche.id),
                  stages: parseInvestorStages(investor.stages),
                }}
                niches={niches}
              />
            </CardContent>
          </Card>
        ) : null}

        {professional ? (
          <Card>
            <CardHeader>
              <CardTitle>Perfil profissional</CardTitle>
              <CardDescription>
                Mostre suas habilidades para as startups que estão contratando.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ProfessionalProfileForm profile={professional} />
            </CardContent>
          </Card>
        ) : null}

        <Card id="ia" className="scroll-mt-6 lg:col-start-2">
          <CardHeader>
            <CardTitle>Inteligência artificial</CardTitle>
            <CardDescription>
              Cadastre sua chave do OpenRouter para usar a IA do Synergy com a sua própria cota.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {aiUses.length > 0 ? (
              <ul className="space-y-1 text-sm text-slate-700">
                {aiUses.map((use) => (
                  <li key={use}>{use}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-600">
                Nenhum recurso do seu tipo de conta usa IA por enquanto. A chave fica guardada para
                quando houver.
              </p>
            )}
            <AiKeyForm
              saved={
                aiKey ? { last4: aiKey.last4, updatedLabel: formatDate(aiKey.updatedAt) } : null
              }
            />
            <ul className="list-disc space-y-1 pl-5 text-xs text-slate-500">
              <li>
                Sua chave é usada só nos pedidos feitos por você. Ela nunca é usada para outra
                pessoa, nunca volta para o navegador e fica guardada cifrada (AES-256-GCM), presa à
                sua conta.
              </li>
              <li>
                Antes de qualquer texto ir para a IA, o Synergy remove nomes, e-mails, telefones,
                links, CPF, CNPJ e outros dados pessoais.
              </li>
              <li>
                Os modelos gratuitos do OpenRouter permitem 50 chamadas por dia (1.000 para contas
                que já compraram US$ 10 em créditos).
              </li>
              <li>
                {aiSource === 'shared'
                  ? 'Sem chave própria, você usa a chave compartilhada do Synergy, com limite de uso.'
                  : aiSource === 'own'
                    ? 'Se você remover a chave, os recursos continuam funcionando por regras, sem a parte da IA.'
                    : 'Sem chave, os recursos continuam funcionando por regras, sem a parte da IA.'}
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
