import {
  addAnswer,
  addPlayer,
  checkAnswer,
  GameError,
  isNewer,
  playerView,
  type AnswerMessage,
  type GameState,
  type JoinMessage,
  type SyncReply,
} from "./game";

// El servidor no guarda nada de forma permanente: la partida vive en el localStorage
// del navegador del anfitrión. Acá solo queda, en memoria, la última copia que mandó
// (para mostrársela a los celulares) y los ingresos y respuestas que todavía no le
// llegaron. Si el servidor se reinicia, el anfitrión vuelve a mandar su copia.

interface Relay {
  state: GameState | null;
  /** Por jugador: mensajes que la copia del anfitrión todavía no refleja. */
  joins: Map<string, JoinMessage>;
  answers: Map<string, AnswerMessage>;
}

function relay(): Relay {
  const g = globalThis as { __triviaRelay?: Relay };
  return (g.__triviaRelay ??= { state: null, joins: new Map(), answers: new Map() });
}

function currentGame() {
  const { state } = relay();
  if (!state) throw new GameError("El juego todavía no está listo, probá de nuevo en un momento", 503);
  return state;
}

export function join(name: string, existingId?: string) {
  const state = currentGame();
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 20);
  if (!clean) throw new GameError("Escribí tu nombre");

  const me = existingId ? state.players[existingId] : undefined;
  if (me) return { id: me.id, name: me.name };
  if (Object.values(state.players).some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
    throw new GameError("Ese nombre ya está en uso, probá con otro");
  }
  const message: JoinMessage = { id: crypto.randomUUID(), name: clean, at: Date.now() };
  // Se aplica ya a la copia del servidor, así el celular se ve adentro sin esperar al anfitrión.
  addPlayer(state, message);
  relay().joins.set(message.id, message);
  return { id: message.id, name: message.name };
}

export function answer(playerId: string, choice: number) {
  const state = currentGame();
  const now = Date.now();
  checkAnswer(state, playerId, choice, now);
  const message: AnswerMessage = { playerId, gameId: state.gameId, q: state.q, choice, at: now };
  const accepted = addAnswer(state, message);
  if (accepted) relay().answers.set(playerId, message);
  return { accepted };
}

export function view(playerId: string) {
  return playerView(currentGame(), playerId, Date.now());
}

/**
 * El anfitrión manda su copia de la partida (null si todavía no tiene) y recibe los
 * ingresos y respuestas pendientes. Si el servidor tiene una copia más nueva (otra
 * pestaña u otro dispositivo del anfitrión), se la devuelve para que la adopte.
 */
export function sync(incoming: GameState | null): SyncReply {
  const r = relay();
  if (incoming && !(r.state && isNewer(r.state, incoming))) {
    r.state = incoming;
    // Lo que la copia nueva ya refleja (o descarta) deja de estar pendiente.
    for (const [id, message] of r.joins) if (!addPlayer(incoming, message)) r.joins.delete(id);
    for (const [id, message] of r.answers) if (!addAnswer(incoming, message)) r.answers.delete(id);
  }
  return {
    now: Date.now(),
    state: r.state && (!incoming || isNewer(r.state, incoming)) ? r.state : undefined,
    joins: [...r.joins.values()],
    answers: [...r.answers.values()],
  };
}
