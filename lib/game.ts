import { SCORING } from "./config";
import { QUESTIONS, type Question } from "./questions";
import { getStore } from "./store";
import type { HostView, Phase, PlayerView, RankedPlayer, RoundSummary } from "./types";

interface GameState {
  gameId: string;
  phase: Phase;
  q: number;
  /** Momento del servidor (ms) en que se abren las respuestas de la pregunta actual. */
  startedAt: number;
  round: RoundResult | null;
  /** Preguntas que cargó el anfitrión para esta partida. Si no hay, se usan las de `lib/questions.ts`. */
  questions?: Question[];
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

export class GameError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const K = {
  state: "trivia:state",
  players: "trivia:players",
  answers: (gameId: string, q: number) => `trivia:${gameId}:answers:${q}`,
  revealLock: (gameId: string, q: number) => `trivia:${gameId}:reveal:${q}`,
};
const DAY = 60 * 60 * 24;

const timeLimitMs = (q: Question) => (q.timeLimit ?? SCORING.defaultTimeLimitSec) * 1000;

const questionsOf = (state: GameState) => state.questions ?? QUESTIONS;

function newState(): GameState {
  return { gameId: crypto.randomUUID().slice(0, 8), phase: "lobby", q: 0, startedAt: 0, round: null };
}

async function getState(): Promise<GameState> {
  const store = getStore();
  const raw = await store.get(K.state);
  if (raw) return JSON.parse(raw);
  const fresh = newState();
  await store.set(K.state, JSON.stringify(fresh), { nx: true });
  return JSON.parse((await store.get(K.state)) ?? JSON.stringify(fresh));
}

async function saveState(state: GameState) {
  await getStore().set(K.state, JSON.stringify(state));
}

async function getPlayers(): Promise<Player[]> {
  const all = await getStore().hgetall(K.players);
  return Object.values(all).map((v) => JSON.parse(v) as Player);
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

function timing(state: GameState) {
  if (state.phase !== "question") return { startsInMs: 0, remainingMs: 0 };
  const now = Date.now();
  const limit = timeLimitMs(questionsOf(state)[state.q]);
  return {
    startsInMs: Math.max(0, state.startedAt - now),
    remainingMs: Math.max(0, Math.min(limit, state.startedAt + limit - now)),
  };
}

function hasQuestion(phase: Phase) {
  return phase === "question" || phase === "reveal" || phase === "scoreboard";
}

// ---------------------------------------------------------------- jugadores

export async function join(name: string, existingId?: string) {
  const store = getStore();
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 20);
  if (!clean) throw new GameError("Escribí tu nombre");

  const players = await getPlayers();
  if (existingId) {
    const me = players.find((p) => p.id === existingId);
    if (me) return { id: me.id, name: me.name };
  }
  if (players.some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
    throw new GameError("Ese nombre ya está en uso, probá con otro");
  }
  const player: Player = { id: crypto.randomUUID(), name: clean, score: 0, joinedAt: Date.now() };
  await store.hset(K.players, { [player.id]: JSON.stringify(player) });
  return { id: player.id, name: player.name };
}

export async function answer(playerId: string, choice: number) {
  const store = getStore();
  const [state, rawPlayer] = await Promise.all([getState(), store.hget(K.players, playerId)]);
  if (!rawPlayer) throw new GameError("Jugador no encontrado", 404);
  if (state.phase !== "question") throw new GameError("La pregunta está cerrada");

  const question = questionsOf(state)[state.q];
  if (!Number.isInteger(choice) || choice < 0 || choice >= question.options.length) {
    throw new GameError("Respuesta inválida");
  }
  const t = Date.now() - state.startedAt;
  if (t < 0) throw new GameError("Todavía no empezó");
  if (t > timeLimitMs(question) + SCORING.graceMs) throw new GameError("Se acabó el tiempo");

  const key = K.answers(state.gameId, state.q);
  const ok = await store.hsetnx(key, playerId, JSON.stringify({ c: choice, t } satisfies Answer));
  if (ok) await store.expire(key, DAY);
  return { accepted: ok };
}

export async function playerView(playerId: string): Promise<PlayerView> {
  const store = getStore();
  const [state, rawMe] = await Promise.all([getState(), store.hget(K.players, playerId)]);
  const questions = questionsOf(state);
  const question = hasQuestion(state.phase) ? questions[state.q] : null;

  const base: PlayerView = {
    phase: state.phase,
    questionIndex: state.q,
    totalQuestions: questions.length,
    question: question ? { text: question.text, options: question.options } : null,
    ...timing(state),
    me: null,
    myAnswer: null,
    result: null,
  };
  if (!rawMe) return base;
  const me = JSON.parse(rawMe) as Player;
  base.me = { id: me.id, name: me.name, score: me.score, rank: null, total: 0 };

  if (state.phase === "question") {
    const raw = await store.hget(K.answers(state.gameId, state.q), playerId);
    base.myAnswer = raw ? (JSON.parse(raw) as Answer).c : null;
  }

  if (state.phase === "reveal" || state.phase === "scoreboard" || state.phase === "final") {
    const ranked = rankPlayers(await getPlayers(), state.round);
    base.me.rank = ranked.find((p) => p.id === playerId)?.rank ?? null;
    base.me.total = ranked.length;
    if (state.round && state.phase !== "final") {
      const raw = await store.hget(K.answers(state.gameId, state.round.q), playerId);
      const mine = raw ? (JSON.parse(raw) as Answer) : null;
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

export async function hostView(): Promise<HostView> {
  const store = getStore();
  const [state, players] = await Promise.all([getState(), getPlayers()]);
  const questions = questionsOf(state);
  const question = hasQuestion(state.phase) ? questions[state.q] : null;
  const answered =
    state.phase === "question" ? await store.hlen(K.answers(state.gameId, state.q)) : 0;
  return {
    phase: state.phase,
    questionIndex: state.q,
    totalQuestions: questions.length,
    question: question
      ? { text: question.text, options: question.options, correct: question.correct }
      : null,
    ...timing(state),
    answered,
    players: rankPlayers(players, state.round),
    round: state.round,
  };
}

function openQuestion(state: GameState, q: number) {
  state.phase = "question";
  state.q = q;
  state.startedAt = Date.now() + SCORING.countdownMs;
}

async function reveal(state: GameState): Promise<boolean> {
  const store = getStore();
  // Evita que dos pestañas del anfitrión revelen (y puntúen) la misma pregunta dos veces.
  const locked = await store.set(K.revealLock(state.gameId, state.q), "1", { nx: true, ex: DAY });
  if (!locked) return false;

  const question = questionsOf(state)[state.q];
  const limit = timeLimitMs(question);
  const [rawAnswers, players] = await Promise.all([
    store.hgetall(K.answers(state.gameId, state.q)),
    getPlayers(),
  ]);
  const answers = Object.entries(rawAnswers).map(([id, v]) => ({ id, ...(JSON.parse(v) as Answer) }));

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

  const updated: Record<string, string> = {};
  for (const p of players) {
    if (points[p.id]) updated[p.id] = JSON.stringify({ ...p, score: p.score + points[p.id] });
  }
  await store.hset(K.players, updated);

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
    first: first
      ? { name: players.find((p) => p.id === first.id)?.name ?? "?", ms: first.t }
      : null,
  };
  return true;
}

/** Valida las preguntas que manda el anfitrión al empezar (salen del localStorage de su navegador). */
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

export type HostAction = "start" | "reveal" | "scoreboard" | "next" | "reset" | "kick";

export async function hostAction(
  action: HostAction,
  { playerId, questions }: { playerId?: string; questions?: unknown } = {},
) {
  const store = getStore();
  const state = await getState();

  switch (action) {
    case "start":
      if (state.phase !== "lobby") throw new GameError("El juego ya empezó");
      if (questions !== undefined) state.questions = parseQuestions(questions);
      if (!questionsOf(state).length) throw new GameError("No hay preguntas cargadas");
      openQuestion(state, 0);
      break;
    case "reveal":
      if (state.phase !== "question") return;
      // Otra pestaña ya reveló: no pisar su estado más nuevo.
      if (!(await reveal(state))) return;
      break;
    case "scoreboard":
      if (state.phase !== "reveal") return;
      state.phase = "scoreboard";
      break;
    case "next":
      if (state.phase !== "scoreboard") return;
      if (state.q + 1 < questionsOf(state).length) openQuestion(state, state.q + 1);
      else state.phase = "final";
      break;
    case "reset":
      await store.del(K.players);
      await saveState(newState());
      return;
    case "kick":
      if (playerId) await store.hdel(K.players, playerId);
      return;
    default:
      throw new GameError("Acción desconocida");
  }
  await saveState(state);
}
