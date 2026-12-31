"use client";

import { useMemo } from "react";
import { useStoredValue, writeStorage } from "./hooks";

const KEY = "trivia-player";

export interface StoredPlayer {
  id: string;
  name: string;
}

/** El jugador guardado en este celular: `undefined` mientras carga, null si no hay. */
export function useStoredPlayer(): StoredPlayer | null | undefined {
  const raw = useStoredValue(KEY);
  return useMemo(() => {
    if (raw === undefined) return undefined;
    try {
      return raw ? (JSON.parse(raw) as StoredPlayer) : null;
    } catch {
      return null;
    }
  }, [raw]);
}

export function savePlayer(p: StoredPlayer) {
  writeStorage(KEY, JSON.stringify(p));
}

export function clearPlayer() {
  writeStorage(KEY, null);
}
