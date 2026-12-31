import { SCORING } from "./config";
import type { Question } from "./questions";
import type { HostView, Phase, PlayerView, RankedPlayer, RoundSummary } from "./types";

// Reglas del juego, sin almacenamiento: funciones puras sobre un `GameState`.
// La partida vive en el localStorage del navegador del anfitrión (`components/game.ts`);
// el servidor solo guarda en memoria la última copia que recibió (`lib/relay.ts`).

export interface GameState {
  gameId: string;
  /** Versión de esta copia: cuándo se creó la partida, cuántos cambios lleva y un desempate (ver `isNewer`). */
  createdAt: number;
  rev: number;
  tie: number;
  phase: Phase;
  q: number;
  /** Momento (ms, reloj del servidor) en que se abren las respuestas de la pregunta actual. */
  startedAt: number;
  /** La pregunta ya no acepta respuestas: el anfitrión la cierra justo antes de revelar. */
  closed: boolean;
  round: RoundResult | null;
  /** Preguntas de la partida: se copian del localStorage del anfitrión al empezar. */
  questions: Question[];
  players: Record<string, Player>;
  /** Respuestas a la pregunta actual, por jugador. */
  answers: Record<string, Answer>;
  /** Jugadores que quitó el anfitrión, para no volver a sumarlos. */
  kicked: string[];
}

interface RoundResult extends RoundSummary {
  q: number;
  points: Record<string, number>;
  firstId: string | null;
}

interface Player {
  id: string;
  name: string;
  score: number;
  joinedAt: number;
}

interface Answer {
  c: number;
  /** Milisegundos desde que se abrió la pregunta. */
  t: number;
}

/** Un jugador que entró: lo recibe el servidor y se lo pasa al anfitrión. */
export interface JoinMessage {
  id: string;
  name: string;
  at: number;
}

/** Una respuesta que aceptó el servidor, con su hora de llegada. */
export interface AnswerMessage {
  playerId: string;
  gameId: string;
  q: number;
  choice: number;
  at: number;
}

/** Respuesta del servidor a cada sincronización del anfitrión. */
export interface SyncReply {
  /** Hora del servidor (ms), para estimar la diferencia con el reloj del anfitrión. */
  now: number;
  /** La copia del servidor, solo si es más nueva que la que mandó el anfitrión. */
  state?: GameState;
  joins: JoinMessage[];
  answers: AnswerMessage[];
}

export class GameError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const PHASES: Phase[] = ["lobby", "question", "reveal", "scoreboard", "final"];

const timeLimitMs = (q: Question) => (q.timeLimit ?? SCORING.defaultTimeLimitSec) * 1000;

export function newGame(now: number): GameState {
  return {
    // Sin crypto.randomUUID: no existe en el navegador cuando se entra por http://192.168.x.x.
    gameId: Math.random().toString(36).slice(2, 10),
    createdAt: now,
    rev: 0,
    tie: Math.random(),
    phase: "lobby",
    q: 0,
    startedAt: 0,
    closed: false,
    round: null,
    questions: [],
    players: {},
    answers: {},
    kicked: [],
  };
}

/** Entre dos copias gana la partida más nueva y, dentro de la misma partida, la que tiene más cambios. */
export function isNewer(a: GameState, b: GameState) {
  if (a.createdAt !== b.createdAt) return a.createdAt > b.createdAt;
  if (a.rev !== b.rev) return a.rev > b.rev;
  return a.tie > b.tie;
}

/** Marca un cambio hecho por el anfitrión. */
export function touch(state: GameState) {
  state.rev++;
  state.tie = Math.random();
}

/** Chequeo liviano de lo que se lee del localStorage o llega al servidor. */
export function isGameState(value: unknown): value is GameState {
  const s = value as GameState | null;
  return (
    typeof s === "object" &&
    s !== null &&
    typeof s.gameId === "string" &&
    typeof s.createdAt === "number" &&
    typeof s.rev === "number" &&
    typeof s.tie === "number" &&
    typeof s.startedAt === "number" &&
    PHASES.includes(s.phase) &&
    Array.isArray(s.questions) &&
    (s.phase === "lobby" || s.questions[s.q] != null) &&
    typeof s.players === "object" &&
    s.players !== null &&
    typeof s.answers === "object" &&
    s.answers !== null &&
    Array.isArray(s.kicked)
  );
}

function rankPlayers(players: Player[], round: RoundResult | null): RankedPlayer[] {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
  return sorted.map((p) => ({
    id: p.id,
    name: p.name,
    score: p.score,
    rank: 1 + sorted.filter((o) => o.score > p.score).length,
    lastPoints: round?.points[p.id] ?? 0,
  }));
}

function hasQuestion(phase: Phase) {
  return phase === "question" || phase === "reveal" || phase === "scoreboard";
}

// ---------------------------------------------------------------- jugadores

/** Suma un jugador. Devuelve false si ya estaba o si el anfitrión lo quitó. */
export function addPlayer(state: GameState, { id, name, at }: JoinMessage) {
  if (state.players[id] || state.kicked.includes(id)) return false;
  state.players[id] = { id, name, score: 0, joinedAt: at };
  return true;
}

/** Valida una respuesta recién llegada (`now`: reloj del servidor). */
export function checkAnswer(state: GameState, playerId: string, choice: number, now: number) {
  if (!state.players[playerId]) throw new GameError("Jugador no encontrado", 404);
  if (state.phase !== "question" || state.closed) throw new GameError("La pregunta está cerrada");

  const question = state.questions[state.q];
  if (!Number.isInteger(choice) || choice < 0 || choice >= question.options.length) {
    throw new GameError("Respuesta inválida");
  }
  const t = now - state.startedAt;
  if (t < 0) throw new GameError("Todavía no empezó");
  if (t > timeLimitMs(question) + SCORING.graceMs) throw new GameError("Se acabó el tiempo");
}

/** Guarda una respuesta ya validada. Devuelve false si es de otra pregunta o el jugador ya respondió. */
export function addAnswer(state: GameState, { playerId, gameId, q, choice, at }: AnswerMessage) {
  if (state.phase !== "question" || gameId !== state.gameId || q !== state.q) return false;
  if (!state.players[playerId] || state.answers[playerId]) return false;
  state.answers[playerId] = { c: choice, t: Math.max(0, at - state.startedAt) };
  return true;
}

/** Lo que ve un jugador (`now`: reloj del servidor). */
export function playerView(state: GameState, playerId: string, now: number): PlayerView {
  const question = hasQuestion(state.phase) ? state.questions[state.q] : null;
  const limit = state.phase === "question" ? timeLimitMs(state.questions[state.q]) : 0;

  const base: PlayerView = {
    phase: state.phase,
    questionIndex: state.q,
    totalQuestions: state.questions.length,
    question: question ? { text: question.text, options: question.options } : null,
    startsInMs: state.phase === "question" ? Math.max(0, state.startedAt - now) : 0,
    remainingMs: Math.max(0, Math.min(limit, state.startedAt + limit - now)),
    me: null,
    myAnswer: null,
    result: null,
  };
  const me = state.players[playerId];
  if (!me) return base;
  base.me = { id: me.id, name: me.name, score: me.score, rank: null, total: 0 };

  const mine = state.answers[playerId] ?? null;
  if (state.phase === "question") base.myAnswer = mine?.c ?? null;

  if (state.phase === "reveal" || state.phase === "scoreboard" || state.phase === "final") {
    const ranked = rankPlayers(Object.values(state.players), state.round);
    base.me.rank = ranked.find((p) => p.id === playerId)?.rank ?? null;
    base.me.total = ranked.length;
    if (state.round && state.phase !== "final") {
      base.myAnswer = mine?.c ?? null;
      base.result = {
        correct: state.round.correct,
        myPoints: state.round.points[playerId] ?? 0,
        wasCorrect: mine?.c === state.round.correct,
        wasFirst: state.round.firstId === playerId,
      };
    }
  }
  return base;
}

// ---------------------------------------------------------------- anfitrión

/** Lo que muestra la pantalla del anfitrión. `clockOffset`: reloj del servidor menos el del anfitrión. */
export function hostView(state: GameState, clockOffset: number): HostView {
  const question = hasQuestion(state.phase) ? state.questions[state.q] : null;
  const asking = state.phase === "question";
  const startAt = asking ? state.startedAt - clockOffset : 0;
  return {
    phase: state.phase,
    questionIndex: state.q,
    totalQuestions: state.questions.length,
    question: question
      ? { text: question.text, options: question.options, correct: question.correct }
      : null,
    startAt,
    endAt: asking ? startAt + timeLimitMs(state.questions[state.q]) : 0,
    answered: asking ? Object.keys(state.answers).length : 0,
    players: rankPlayers(Object.values(state.players), state.round),
    round: state.round,
  };
}

function openQuestion(state: GameState, q: number, now: number) {
  state.phase = "question";
  state.q = q;
  state.startedAt = now + SCORING.countdownMs;
  state.closed = false;
  state.answers = {};
}

function reveal(state: GameState) {
  const question = state.questions[state.q];
  const limit = timeLimitMs(question);
  const answers = Object.entries(state.answers).map(([id, a]) => ({ id, ...a }));

  const counts = question.options.map(() => 0);
  for (const a of answers) counts[a.c]++;

  const correct = answers.filter((a) => a.c === question.correct).sort((a, b) => a.t - b.t);
  const points: Record<string, number> = {};
  correct.forEach((a, i) => {
    const speed = Math.max(0, 1 - a.t / limit);
    points[a.id] =
      SCORING.correct +
      Math.round(SCORING.speedBonusMax * speed) +
      (i === 0 ? SCORING.firstBonus : 0);
  });
  for (const p of Object.values(state.players)) p.score += points[p.id] ?? 0;

  const first = correct[0];
  state.phase = "reveal";
  state.round = {
    q: state.q,
    correct: question.correct,
    counts,
    answered: answers.length,
    correctCount: correct.length,
    points,
    firstId: first?.id ?? null,
    first: first ? { name: state.players[first.id]?.name ?? "?", ms: first.t } : null,
  };
}

/** Valida las preguntas con las que se empieza (salen del localStorage del anfitrión). */
function parseQuestions(input: unknown): Question[] {
  if (!Array.isArray(input)) throw new GameError("Preguntas inválidas");
  return input.map((raw, i) => {
    const { text, options, correct, timeLimit } = (raw ?? {}) as Partial<Question>;
    if (
      typeof text !== "string" ||
      !text.trim() ||
      !Array.isArray(options) ||
      options.length < 2 ||
      options.length > 4 ||
      !options.every((o) => typeof o === "string" && o.trim()) ||
      typeof correct !== "number" ||
      !Number.isInteger(correct) ||
      correct < 0 ||
      correct >= options.length ||
      (timeLimit !== undefined && !(Number.isFinite(timeLimit) && timeLimit > 0))
    ) {
      throw new GameError(`La pregunta ${i + 1} es inválida`);
    }
    return { text: text.trim(), options: options.map((o) => o.trim()), correct, timeLimit };
  });
}

export type HostAction = "start" | "close" | "reveal" | "scoreboard" | "next" | "reset" | "kick";

/**
 * Aplica una acción del anfitrión y devuelve la partida resultante
 * (`now`: reloj del servidor). Si la acción no corresponde a la fase actual, no cambia nada.
 */
export function hostAction(
  state: GameState,
  action: HostAction,
  { playerId, questions, now }: { playerId?: string; questions?: unknown; now: number },
): GameState {
  switch (action) {
    case "start": {
      if (state.phase !== "lobby") throw new GameError("El juego ya empezó");
      const parsed = parseQuestions(questions ?? []);
      if (!parsed.length) throw new GameError("No hay preguntas cargadas");
      state.questions = parsed;
      openQuestion(state, 0, now);
      break;
    }
    case "close":
      if (state.phase !== "question" || state.closed) return state;
      state.closed = true;
      break;
    case "reveal":
      if (state.phase !== "question") return state;
      reveal(state);
      break;
    case "scoreboard":
      if (state.phase !== "reveal") return state;
      state.phase = "scoreboard";
      break;
    case "next":
      if (state.phase !== "scoreboard") return state;
      if (state.q + 1 < state.questions.length) openQuestion(state, state.q + 1, now);
      else state.phase = "final";
      break;
    case "reset":
      // Siempre más nueva que la partida que reemplaza.
      return newGame(Math.max(now, state.createdAt + 1));
    case "kick":
      if (!playerId || !state.players[playerId]) return state;
      delete state.players[playerId];
      delete state.answers[playerId];
      state.kicked.push(playerId);
      break;
    default:
      throw new GameError("Acción desconocida");
  }
  touch(state);
  return state;
}
