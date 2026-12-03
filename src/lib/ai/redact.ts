// Remove dados pessoais de um texto antes de ele sair do Synergy para um provedor de IA (OpenRouter e o
// modelo escolhido). A IA só precisa do conteúdo: quem escreveu, como contatar e documentos não ajudam
// na análise e não devem chegar a servidores de terceiros.
//
// Cada dado vira um marcador entre colchetes ("[e-mail]", "[telefone]"...), para o texto continuar
// legível e o modelo saber que havia algo ali.

/** Nomes que também devem sumir do texto livre (ex.: o nome da pessoa ou da empresa). */
export type RedactOptions = { names?: ReadonlyArray<string | null | undefined> };

/** Troca o link, mas devolve a pontuação do fim da frase que veio grudada nele. */
const LINK = (match: string) => `[link]${/[.,;:!?]+$/.exec(match)?.[0] ?? ''}`;

// A ordem importa: um e-mail contém algo parecido com um domínio, um CNPJ contém algo parecido com um
// CPF, e um link pode conter números.
const PATTERNS: ReadonlyArray<readonly [RegExp, string | ((match: string) => string)]> = [
  [/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu, '[e-mail]'],
  [/\b(?:https?:\/\/|www\.)[^\s<>"')\]]+/giu, LINK],
  // Domínios soltos (nexapay.com.br, app.empresa.io/contato).
  [
    /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|app|dev|ai|co|me|br|tech|gov|edu)(?:\.br)?\b(?:\/[^\s<>"')\]]*)?/giu,
    LINK,
  ],
  [/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, '[CNPJ]'],
  [/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '[CPF]'],
  // Telefones: +55, DDD com ou sem parênteses, 8 ou 9 dígitos com hífen ou espaço.
  [/(?:\+\s?55\s?)?(?:\(\s?\d{2}\s?\)|\b\d{2})[\s.-]?9?\d{4}[\s.-]\d{4}\b/g, '[telefone]'],
  // Sequências longas sem formatação (CPF, telefone, conta, cartão...).
  [/\b\d{10,19}\b/g, '[número]'],
  [/\b\d{5}-\d{3}\b/g, '[CEP]'],
  // Perfis em redes sociais (@nexapay). Fica depois do e-mail, que também tem "@".
  [/(^|[\s(])@[\p{L}\p{N}_.]{2,}/gmu, '$1[perfil]'],
];

const NAME_MIN_LENGTH = 3;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Troca os nomes informados (sem diferenciar maiúsculas) por "[nome]". */
function redactNames(text: string, names: RedactOptions['names']): string {
  const unique = [
    ...new Set(
      (names ?? [])
        .map((name) => name?.trim() ?? '')
        .filter((name) => name.length >= NAME_MIN_LENGTH),
    ),
  ].sort((a, b) => b.length - a.length); // "Nexa Pay Ltda" antes de "Nexa Pay".
  return unique.reduce(
    (current, name) =>
      current.replace(
        new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, 'giu'),
        '[nome]',
      ),
    text,
  );
}

/** Texto sem e-mails, links, telefones, documentos, CEPs, perfis e os nomes informados. */
export function redactForAi(text: string, options: RedactOptions = {}): string {
  const withoutData = PATTERNS.reduce(
    (current, [pattern, replacement]) =>
      typeof replacement === 'string'
        ? current.replace(pattern, replacement)
        : current.replace(pattern, replacement),
    text,
  );
  return redactNames(withoutData, options.names);
}

/** Igual a `redactForAi`, mantendo `null` como `null`. */
export function redactOptional(text: string | null, options: RedactOptions = {}): string | null {
  return text === null ? null : redactForAi(text, options);
}
