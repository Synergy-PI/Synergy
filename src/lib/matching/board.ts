// Lista de conexões de quem abre a tela: um investidor vê as startups; uma startup, os investidores.
// Junta as regras, a pontuação e o estado da comparação de teses de cada par.
import 'server-only';
import {
  getInvestorCard,
  getStartupCard,
  listInvestorCards,
  listStartupCards,
} from '@/lib/data/matching';
import { listThesisReviews, thesisInputHash, thesisStateOf } from './reviews';
import { evaluateCriteria, type Criterion, type InvestorCard, type StartupCard } from './rules';
import {
  candidateFlag,
  compareCandidates,
  groupOf,
  pickForThesisReview,
  scoreCandidate,
  type CandidateGroup,
  type ScoreBreakdown,
  type ThesisState,
} from './score';

export type BoardViewer =
  { kind: 'investor'; investorId: string } | { kind: 'startup'; startupId: string };

export type MatchCandidate = {
  startup: StartupCard;
  investor: InvestorCard;
  /** Nome do outro lado do par (a startup, para o investidor; o investidor, para a startup). */
  name: string;
  criteria: Criterion[];
  group: CandidateGroup;
  score: ScoreBreakdown;
  thesis: ThesisState;
  /** Está entre os melhores pelas regras e recebe a comparação de teses automaticamente. */
  aiPicked: boolean;
  inputHash: string;
  flag: ReturnType<typeof candidateFlag>;
};

export type MatchBoard = {
  self: StartupCard | InvestorCard;
  candidates: MatchCandidate[];
  /** Pares escolhidos para a IA que ainda não têm resultado (a tela acompanha até terminarem). */
  waiting: Array<{ startupId: string; investorId: string; inputHash: string }>;
};

export async function getMatchBoard(viewer: BoardViewer): Promise<MatchBoard | null> {
  const [self, others, reviews] =
    viewer.kind === 'investor'
      ? await Promise.all([
          getInvestorCard(viewer.investorId),
          listStartupCards(),
          listThesisReviews({ investorId: viewer.investorId }),
        ])
      : await Promise.all([
          getStartupCard(viewer.startupId),
          listInvestorCards(),
          listThesisReviews({ startupId: viewer.startupId }),
        ]);
  if (!self) return null;

  const draft = others.map((other) => {
    const startup = (viewer.kind === 'investor' ? other : self) as StartupCard;
    const investor = (viewer.kind === 'investor' ? self : other) as InvestorCard;
    const criteria = evaluateCriteria(startup, investor);
    const group = groupOf(criteria);
    const inputHash = thesisInputHash(startup, investor);
    const review = reviews.find(
      (row) => row.startupId === startup.id && row.investorId === investor.id,
    );
    // Só os que combinam usam a comparação de teses; para os outros ela não conta.
    const thesis: ThesisState =
      group === 'match' ? thesisStateOf(review, inputHash) : { state: 'not_requested' };
    return {
      startup,
      investor,
      name: viewer.kind === 'investor' ? startup.name : (investor.company ?? investor.name),
      criteria,
      group,
      inputHash,
      thesis,
      score: scoreCandidate(criteria, thesis),
      flag: candidateFlag(criteria, thesis),
      aiPicked: false,
    };
  });

  const picked = new Set(pickForThesisReview(draft));
  const candidates = draft
    .map((candidate) => ({ ...candidate, aiPicked: picked.has(candidate) }))
    .toSorted(compareCandidates);

  const waiting = candidates
    .filter(
      (c) => c.aiPicked && (c.thesis.state === 'not_requested' || c.thesis.state === 'queued'),
    )
    .map((c) => ({ startupId: c.startup.id, investorId: c.investor.id, inputHash: c.inputHash }));

  return { self, candidates, waiting };
}

/** Pares escolhidos para a IA que podem entrar na fila (inclui falhas, que a fila reavalia). */
export function pairsToEnqueue(board: MatchBoard) {
  return board.candidates
    .filter((c) => c.aiPicked && c.thesis.state !== 'done')
    .map((c) => ({ startupId: c.startup.id, investorId: c.investor.id, inputHash: c.inputHash }));
}
