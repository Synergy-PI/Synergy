import { describe, expect, it } from 'vitest';
import { buildMatchAiInput, parseMatchAiResponse } from './ai';
import { aiSkipReason, decideMatch, type AiRun } from './decide';
import { i02, i02Expansion, lume, lumeContradictory, lumeWithoutAsk } from './fixtures';
import { criteriaGate, evaluateCriteria } from './rules';

const statuses = (criteria: ReturnType<typeof evaluateCriteria>) =>
  Object.fromEntries(criteria.map((criterion) => [criterion.key, criterion.status]));

function aiDone(content: string, startup = lume, investor = i02): AiRun {
  const parsed = parseMatchAiResponse(content, startup, investor);
  if (!parsed.ok) throw new Error(parsed.reason);
  return {
    status: 'done',
    model: 'teste',
    durationMs: 1,
    input: buildMatchAiInput(startup, investor),
    assessment: parsed.assessment,
  };
}

const compatibleResponse = JSON.stringify({
  aderencia: 'alta',
  resumo: 'A Lume faz software de gestão para produtoras culturais, foco declarado na tese.',
  argumentos: [
    {
      texto: 'A tese prefere software que profissionalize a gestão de produtoras.',
      fonte: 'investidor',
      trecho: 'software que profissionalize a gestão de produtoras e espaços culturais',
    },
    {
      texto: 'A startup já tem 6 produtoras pagantes.',
      fonte: 'startup',
      trecho: 'Estamos em validação comercial com 6 produtoras pagantes em Recife.',
    },
  ],
  divergencias: [],
  perguntas: ['Qual é a receita mensal atual?'],
});

describe('evaluateCriteria', () => {
  it('compatível: setor, estágio e faixa atendidos', () => {
    const criteria = evaluateCriteria(lume, i02);
    expect(statuses(criteria)).toEqual({ sector: 'met', stage: 'met', ticket: 'met' });
    expect(criteriaGate(criteria)).toBe('met');
    expect(criteria[2].explanation).toContain('dentro da faixa');
  });

  it('incompatível: o estágio exclui a startup', () => {
    const criteria = evaluateCriteria(lume, i02Expansion);
    expect(statuses(criteria)).toEqual({ sector: 'met', stage: 'failed', ticket: 'met' });
    expect(criteriaGate(criteria)).toBe('failed');
  });

  it('insuficiente: sem valor buscado, a faixa fica pendente', () => {
    const criteria = evaluateCriteria(lumeWithoutAsk, i02);
    expect(statuses(criteria)).toEqual({ sector: 'met', stage: 'met', ticket: 'missing' });
    expect(criteriaGate(criteria)).toBe('missing');
  });

  it('valor fora da faixa conta como falha do critério, mas não elimina', () => {
    expect(statuses(evaluateCriteria({ ...lume, fundingAsk: 250_000 }, i02)).ticket).toBe('failed');
    expect(statuses(evaluateCriteria({ ...lume, fundingAsk: 50_000 }, i02)).ticket).toBe('failed');
    expect(statuses(evaluateCriteria({ ...lume, fundingAsk: 200_000 }, i02)).ticket).toBe('met');
    expect(criteriaGate(evaluateCriteria({ ...lume, fundingAsk: 250_000 }, i02))).toBe('met');
  });

  it('setor diferente elimina; setor não declarado fica pendente', () => {
    const other = { ...lume, nicheId: 1, nicheName: 'Fintech' };
    expect(statuses(evaluateCriteria(other, i02)).sector).toBe('failed');
    expect(statuses(evaluateCriteria(lume, { ...i02, niches: [] })).sector).toBe('missing');
  });
});

describe('buildMatchAiInput', () => {
  it('não envia nomes nem dados de contato das partes', () => {
    const startup = {
      ...lume,
      pitch: `${lume.pitch} Fale com a Lume Criativo: contato@lume.art.br, (81) 99876-5432.`,
    };
    const investor = {
      ...i02,
      name: 'Marina Souza',
      company: 'Souza Capital',
      thesis: `${i02.thesis} Marina Souza (Souza Capital) responde em www.souzacapital.com.br.`,
    };
    const input = buildMatchAiInput(startup, investor);
    for (const sensitive of [
      'Lume Criativo',
      'Marina Souza',
      'Souza Capital',
      'contato@lume.art.br',
      '99876-5432',
      'souzacapital',
    ]) {
      expect(input).not.toContain(sensitive);
    }
    expect(input).toContain('[e-mail]');
    expect(input).toContain('[telefone]');
    expect(input).toContain('[nome]');
    expect(input).not.toContain('"nome"');
  });

  it('confere os trechos citados contra o texto filtrado que a IA recebeu', () => {
    const startup = { ...lume, pitch: `${lume.pitch} Contato: contato@lume.art.br.` };
    const parsed = parseMatchAiResponse(
      JSON.stringify({
        aderencia: 'media',
        resumo: 'Há aderência parcial.',
        argumentos: [
          { texto: 'Informa um contato.', fonte: 'startup', trecho: 'Contato: [e-mail]' },
        ],
        divergencias: [],
        perguntas: [],
      }),
      startup,
      i02,
    );
    expect(parsed.ok && parsed.assessment.arguments).toHaveLength(1);
  });
});

describe('parseMatchAiResponse', () => {
  it('aceita argumentos com trecho literal, mesmo com acentos e aspas diferentes', () => {
    const parsed = parseMatchAiResponse(
      JSON.stringify({
        aderencia: 'média',
        resumo: 'ok',
        argumentos: [
          {
            texto: 'Foco em produtoras culturais.',
            fonte: 'startup',
            trecho: '“software para produtoras  culturais”',
          },
        ],
      }),
      lume,
      i02,
    );
    expect(parsed.ok && parsed.assessment.fit).toBe('medium');
    expect(parsed.ok && parsed.assessment.arguments).toHaveLength(1);
  });

  it('descarta trechos que não existem na ficha indicada', () => {
    const parsed = parseMatchAiResponse(
      JSON.stringify({
        aderencia: 'alta',
        argumentos: [
          { texto: 'Inventado.', fonte: 'startup', trecho: 'faturamos 2 milhões por ano' },
          // Existe, mas na ficha do investidor, não na da startup.
          { texto: 'Trocado.', fonte: 'startup', trecho: 'economia criativa na fase de validação' },
        ],
      }),
      lume,
      i02,
    );
    expect(parsed.ok && parsed.assessment.arguments).toHaveLength(0);
    expect(parsed.ok && parsed.assessment.discarded).toBe(2);
  });

  it('descarta afirmação com número que não está nas fichas', () => {
    const parsed = parseMatchAiResponse(
      JSON.stringify({
        aderencia: 'alta',
        resumo: 'A startup tem 40 clientes.',
        argumentos: [
          {
            texto: 'São 12 produtoras pagantes.',
            fonte: 'startup',
            trecho: 'com 6 produtoras pagantes',
          },
          { texto: 'Pede R$ 120 mil.', fonte: 'startup', trecho: 'com 6 produtoras pagantes' },
        ],
      }),
      lume,
      i02,
    );
    expect(parsed.ok && parsed.assessment.summary).toBeNull();
    expect(parsed.ok && parsed.assessment.arguments.map((a) => a.text)).toEqual([
      'Pede R$ 120 mil.',
    ]);
  });

  it('descarta argumento que só repete o trecho ou cita o texto inteiro (falha da versão 1.0)', () => {
    const parsed = parseMatchAiResponse(
      JSON.stringify({
        aderencia: 'alta',
        argumentos: [
          { texto: i02.thesis, fonte: 'investidor', trecho: i02.thesis },
          {
            texto: 'A tese e a startup falam do mesmo público.',
            fonte: 'investidor',
            trecho: i02.thesis,
          },
        ],
      }),
      lume,
      i02,
    );
    expect(parsed.ok && parsed.assessment.arguments).toHaveLength(0);
    expect(parsed.ok && parsed.assessment.discarded).toBe(2);
  });

  it('recusa resposta sem JSON ou sem grau de aderência', () => {
    expect(parseMatchAiResponse('não sei', lume, i02).ok).toBe(false);
    expect(parseMatchAiResponse('{"aderencia":"talvez"}', lume, i02).ok).toBe(false);
  });

  it('aceita JSON cercado de texto', () => {
    expect(parseMatchAiResponse('```json\n{"aderencia":"baixa"}\n```', lume, i02).ok).toBe(true);
  });
});

describe('decideMatch: os quatro cenários do enunciado', () => {
  it('compatível: sugere conversa e pede para confirmar o interesse do investidor', () => {
    const criteria = evaluateCriteria(lume, i02);
    expect(aiSkipReason(criteria)).toBeNull();
    const decision = decideMatch(criteria, aiDone(compatibleResponse), i02);
    expect(decision.outcome).toBe('RECOMMENDED');
    expect(decision.headline).toBe('Sugerir uma conversa inicial');
    expect(decision.pendencies[0]).toContain('Confirmar com Investidor I02 o interesse');
  });

  it('incompatível: indica que o estágio exclui a startup, sem chamar a IA', () => {
    const criteria = evaluateCriteria(lume, i02Expansion);
    const skip = aiSkipReason(criteria);
    expect(skip).not.toBeNull();
    const decision = decideMatch(criteria, { status: 'skipped', reason: skip! }, i02Expansion);
    expect(decision.outcome).toBe('NOT_RECOMMENDED');
    expect(decision.reasons[0]).toContain('Estágio');
  });

  it('contraditório: registra o conflito e encaminha para revisão', () => {
    const response = JSON.stringify({
      aderencia: 'alta',
      argumentos: JSON.parse(compatibleResponse).argumentos.slice(0, 1),
      divergencias: [
        {
          texto: 'A ficha diz Validação, mas a descrição diz que a empresa está na ideação.',
          fonte: 'startup',
          trecho: 'A empresa ainda está na fase de ideação',
        },
      ],
    });
    const criteria = evaluateCriteria(lumeContradictory, i02);
    const decision = decideMatch(criteria, aiDone(response, lumeContradictory), i02);
    expect(decision.outcome).toBe('NEEDS_REVIEW');
    expect(decision.pendencies[0]).toContain('A empresa ainda está na fase de ideação');
  });

  it('insuficiente: solicita o valor e suspende a decisão sobre a faixa', () => {
    const criteria = evaluateCriteria(lumeWithoutAsk, i02);
    const decision = decideMatch(
      criteria,
      { status: 'skipped', reason: aiSkipReason(criteria)! },
      i02,
    );
    expect(decision.outcome).toBe('NEEDS_REVIEW');
    expect(decision.pendencies).toEqual([
      'Solicitar à startup o valor buscado e suspender a decisão sobre o critério "faixa de valor".',
    ]);
  });

  it('falha da IA deixa a decisão para revisão manual', () => {
    const decision = decideMatch(
      evaluateCriteria(lume, i02),
      { status: 'failed', error: 'A IA demorou demais para responder.', model: null, input: '' },
      i02,
    );
    expect(decision.outcome).toBe('NEEDS_REVIEW');
  });

  it('valor fora da faixa: chama a IA, mas deixa a decisão para o investidor', () => {
    const big = { ...lume, fundingAsk: 250_000 };
    const criteria = evaluateCriteria(big, i02);
    expect(aiSkipReason(criteria)).toBeNull();
    const decision = decideMatch(criteria, aiDone(compatibleResponse, big), i02);
    expect(decision.outcome).toBe('NEEDS_REVIEW');
    expect(decision.pendencies[0]).toContain('fora da faixa');
  });

  it('aderência baixa não vira recomendação', () => {
    const response = JSON.stringify({ ...JSON.parse(compatibleResponse), aderencia: 'baixa' });
    const decision = decideMatch(evaluateCriteria(lume, i02), aiDone(response), i02);
    expect(decision.outcome).toBe('NEEDS_REVIEW');
  });
});
