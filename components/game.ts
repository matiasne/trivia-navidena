"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addAnswer,
  addPlayer,
  hostAction,
  hostView,
  isGameState,
  isNewer,
  newGame,
  touch,
  type GameState,
  type HostAction,
  type SyncReply,
} from "@/lib/game";
import { readStorage, useStoredValue, writeStorage } from "./hooks";

const KEY = "trivia-game";
const SYNC_MS = 1000;
const SYNC_TIMEOUT_MS = 8000;

function parseGame(raw: string | null | undefined): GameState | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isGameState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

const loadGame = () => parseGame(readStorage(KEY));
const saveGame = (game: GameState) => writeStorage(KEY, JSON.stringify(game));

/**
 * La partida del anfitrión. Vive en el localStorage de este navegador y acá se le
 * aplican todos los cambios. Cada segundo se manda una copia al servidor, para que
 * la vean los celulares, y se reciben los jugadores y las respuestas nuevas.
 */
export function useHostGame(password: string, onLogout: () => void) {
  const raw = useStoredValue(KEY);
  // Reloj del servidor menos el de este navegador: los horarios de la partida van en hora del servidor.
  const [clockOffset, setClockOffset] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const clock = useRef({ offset: 0, samples: [] as { delay: number; offset: number }[] });
  const kick = useRef<() => void>(() => {});

  const sync = useCallback(async () => {
    const sentAt = Date.now();
    const res = await fetch("/api/game", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-host-password": password },
      body: JSON.stringify({ type: "sync", state: loadGame() }),
      // Sin límite, una consulta colgada (se cortó el wifi) frenaría toda la partida.
      signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
    }).catch(() => {
      throw new Error("Sin conexión");
    });
    const receivedAt = Date.now();
    if (res.status === 401) onLogout();
    if (!res.ok) {
      const { error } = await res.json().catch(() => ({}));
      throw new Error(error ?? "Error del servidor");
    }
    const reply = (await res.json()) as SyncReply;

    // De las últimas consultas, la que menos tardó es la que mejor estima la diferencia de relojes.
    const samples = [
      ...clock.current.samples.slice(-9),
      { delay: receivedAt - sentAt, offset: Math.round(reply.now - (sentAt + receivedAt) / 2) },
    ];
    const { offset } = samples.reduce((best, s) => (s.delay < best.delay ? s : best));
    clock.current = { offset, samples };
    setClockOffset(offset);

    // Releer: la partida pudo cambiar (una acción, otra pestaña) mientras viajaba la consulta.
    let game = loadGame();
    let changed = false;
    if (reply.state && (!game || isNewer(reply.state, game))) {
      game = reply.state;
      changed = true;
    }
    if (!game) {
      game = newGame(reply.now);
      changed = true;
    }
    let applied = false;
    for (const message of reply.joins) applied = addPlayer(game, message) || applied;
    for (const message of reply.answers) applied = addAnswer(game, message) || applied;
    if (applied) touch(game);
    if (changed || applied) saveGame(game);
  }, [password, onLogout]);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      clearTimeout(timer);
      try {
        await sync();
        if (alive) setError(null);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Sin conexión");
      }
      if (alive) timer = setTimeout(tick, SYNC_MS);
    };
    kick.current = tick;
    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [sync]);

  /** Aplica una acción del anfitrión. Lanza un GameError si no se puede. */
  const act = useCallback(
    async (action: HostAction, options: { playerId?: string; questions?: unknown } = {}) => {
      const apply = (a: HostAction) => {
        const game = loadGame();
        if (!game) return;
        saveGame(hostAction(game, a, { ...options, now: Date.now() + clock.current.offset }));
      };
      if (action === "reveal") {
        // Cerrar la pregunta y sincronizar antes de puntuar, para que entren
        // las últimas respuestas que aceptó el servidor.
        apply("close");
        await sync();
      }
      apply(action);
      // Mandar el cambio ya, sin esperar al próximo ciclo.
      kick.current();
    },
    [sync],
  );

  const data = useMemo(() => {
    const game = parseGame(raw);
    return game && clockOffset !== null ? hostView(game, clockOffset) : null;
  }, [raw, clockOffset]);

  return { data, error, act };
}
