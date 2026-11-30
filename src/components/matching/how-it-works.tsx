import { Info } from 'lucide-react';
import { AI_TOP_CANDIDATES, SCORE_WEIGHTS } from '@/lib/matching/score';
import { Modal } from '@/components/ui/modal';

const STEPS = [
  [
    'Regras',
    'Setor e estágio definem quem combina. Quem não atende fica em “Fora da sua tese”, com o motivo.',
  ],
  [
    'Pontuação',
    `Setor ${SCORE_WEIGHTS.sector} + estágio ${SCORE_WEIGHTS.stage} + faixa de valor ${SCORE_WEIGHTS.ticket} pontos.`,
  ],
  [
    'Análise das teses',
    `Para os ${AI_TOP_CANDIDATES} melhores, a IA compara a tese do investidor com a descrição da startup e soma até ${SCORE_WEIGHTS.thesis} pontos, citando trechos das fichas.`,
  ],
  ['Resultado', 'Recomendação ou pendência, com as evidências de cada critério.'],
  ['Decisão humana', 'Você revisa a análise e decide se inicia o contato.'],
] as const;

const SCORE_ROWS = [
  ['Setor', SCORE_WEIGHTS.sector, 'Atende: pontuação cheia. Não atende: fora da lista.'],
  ['Estágio', SCORE_WEIGHTS.stage, 'Atende: pontuação cheia. Não atende: fora da lista.'],
  ['Faixa de valor', SCORE_WEIGHTS.ticket, 'Dentro: 20 · valor não informado: 10 · fora: 0.'],
  [
    'Análise das teses',
    SCORE_WEIGHTS.thesis,
    'Aderência alta: 20 · média: 10 · baixa: 0. Com divergência, 0 até alguém revisar.',
  ],
] as const;

/** Botão + modal que explica como a lista é montada. */
export function HowItWorks() {
  return (
    <Modal
      trigger={
        <>
          <Info className="size-4" aria-hidden /> Como funciona o matchmaking
        </>
      }
      title="Como funciona o matchmaking"
      data-testid="how-it-works"
    >
      <div className="space-y-6 text-sm text-slate-700">
        <ol className="space-y-3">
          {STEPS.map(([title, detail], index) => (
            <li key={title} className="flex gap-3">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">
                {index + 1}
              </span>
              <div>
                <p className="font-semibold text-slate-900">{title}</p>
                <p>{detail}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="space-y-2">
          <h3 className="font-semibold text-slate-900">Pontuação (0 a 100)</h3>
          <table className="w-full text-left">
            <thead className="text-xs text-slate-500 uppercase">
              <tr>
                <th className="py-1 pr-3">Critério</th>
                <th className="py-1 pr-3">Até</th>
                <th className="py-1">Regra</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {SCORE_ROWS.map(([label, max, rule]) => (
                <tr key={label} className="align-top">
                  <td className="py-2 pr-3 font-medium text-slate-900">{label}</td>
                  <td className="py-2 pr-3">{max}</td>
                  <td className="py-2">{rule}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-slate-500">
            O match não depende da IA: 80 dos 100 pontos vêm das regras. Quem tem dado faltando
            aparece em “Precisam de informação”.
          </p>
        </div>
      </div>
    </Modal>
  );
}
