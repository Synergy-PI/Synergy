import { describe, expect, it } from 'vitest';
import { redactForAi, redactOptional } from './redact';

describe('redactForAi', () => {
  it('remove e-mails, links e domínios', () => {
    expect(
      redactForAi('Fale com ana.lima+pitch@nexapay.com.br ou veja https://nexapay.com.br/deck'),
    ).toBe('Fale com [e-mail] ou veja [link]');
    expect(redactForAi('Site: www.agrosense.io e nexapay.com.br/contato.')).toBe(
      'Site: [link] e [link].',
    );
  });

  it('remove telefones nos formatos comuns no Brasil', () => {
    expect(redactForAi('Ligue (11) 98765-4321')).toBe('Ligue [telefone]');
    expect(redactForAi('WhatsApp +55 11 98765-4321')).toBe('WhatsApp [telefone]');
    expect(redactForAi('Fixo 11 3456-7890')).toBe('Fixo [telefone]');
    expect(redactForAi('Celular 11987654321')).toBe('Celular [número]');
  });

  it('remove CPF, CNPJ e CEP', () => {
    expect(redactForAi('CPF 123.456.789-09')).toBe('CPF [CPF]');
    expect(redactForAi('CNPJ 12.345.678/0001-95 ou 12345678000195')).toBe('CNPJ [CNPJ] ou [CNPJ]');
    expect(redactForAi('Sede no CEP 01310-100')).toBe('Sede no CEP [CEP]');
  });

  it('remove perfis de redes sociais', () => {
    expect(redactForAi('Siga @nexapay no Instagram')).toBe('Siga [perfil] no Instagram');
  });

  it('mantém valores, anos e percentuais que a análise usa', () => {
    const text =
      'Buscamos R$ 1.500.000 em 2026, com MRR de R$ 120 mil, 35% de margem e 1.200 clientes.';
    expect(redactForAi(text)).toBe(text);
  });

  it('remove os nomes informados sem diferenciar maiúsculas, só como palavra inteira', () => {
    expect(
      redactForAi('A Nexa Pay foi fundada por Ana Lima. A NEXA PAY atende PMEs.', {
        names: ['Nexa Pay', 'Ana Lima', null, ''],
      }),
    ).toBe('A [nome] foi fundada por [nome]. A [nome] atende PMEs.');
    expect(redactForAi('Anatomia', { names: ['Ana'] })).toBe('Anatomia');
  });

  it('troca o nome mais longo primeiro e ignora nomes curtos demais', () => {
    expect(redactForAi('Nexa Pay Ltda e Nexa Pay', { names: ['Nexa Pay', 'Nexa Pay Ltda'] })).toBe(
      '[nome] e [nome]',
    );
    expect(redactForAi('IA no agro', { names: ['IA'] })).toBe('IA no agro');
  });
});

describe('redactOptional', () => {
  it('mantém null', () => {
    expect(redactOptional(null)).toBeNull();
    expect(redactOptional('a@b.com')).toBe('[e-mail]');
  });
});
