"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/** Re-renderiza cada `ms` y devuelve la hora actual (0 hasta montarse). */
export function useNow(ms = 200) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, ms);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [ms]);
  return now;
}

const noopSubscribe = () => () => {};

/** `window.location.origin`, o "" durante el render en el servidor. */
export function useOrigin() {
  return useSyncExternalStore(noopSubscribe, () => window.location.origin, () => "");
}

const STORAGE_EVENT = "trivia-storage";

export function readStorage(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Escribe (o borra, con null) un valor de localStorage y avisa a `useStoredValue`. */
export function writeStorage(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {}
  window.dispatchEvent(new Event(STORAGE_EVENT));
}

/**
 * Lee un valor de localStorage. Devuelve `undefined` durante el render en el
 * servidor / hidratación, y después el string guardado o null.
 */
export function useStoredValue(key: string): string | null | undefined {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener(STORAGE_EVENT, cb);
      window.addEventListener("storage", cb);
      return () => {
        window.removeEventListener(STORAGE_EVENT, cb);
        window.removeEventListener("storage", cb);
      };
    },
    () => readStorage(key),
    () => undefined,
  );
}

/**
 * Consulta `fetcher` cada `intervalMs`. Cada resultado se marca con horarios
 * locales calculados a partir de `startsInMs`/`remainingMs` del servidor, así
 * las cuentas regresivas no dependen de que el reloj del celular esté bien.
 */
export function usePoll<T extends { startsInMs: number; remainingMs: number }>(
  fetcher: (() => Promise<T | null>) | null,
  intervalMs = 1000,
) {
  const [data, setData] = useState<(T & { startAt: number; endAt: number }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fetcherRef = useRef(fetcher);
  const kick = useRef<() => void>(() => {});

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const enabled = fetcher !== null;
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      clearTimeout(timer);
      try {
        const res = await fetcherRef.current?.();
        if (!alive) return;
        if (res) {
          const now = Date.now();
          // Una vez empezada, usar 0 para que un reloj atrasado respecto de esta consulta no vuelva a mostrar la cuenta regresiva.
          const startAt = res.startsInMs > 0 ? now + res.startsInMs : 0;
          setData({ ...res, startAt, endAt: now + res.remainingMs });
          setError(null);
        }
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Sin conexión");
      }
      if (alive) timer = setTimeout(tick, intervalMs);
    };
    kick.current = tick;
    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [enabled, intervalMs]);

  /** Consultar ya (p. ej. después de una acción) en vez de esperar al próximo ciclo. */
  return { data, error, refresh: () => kick.current() };
}
