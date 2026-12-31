"use client";

import { useMemo } from "react";
import type { Question } from "@/lib/questions";
import { useStoredValue, writeStorage } from "./hooks";

const KEY = "trivia-questions";

/** Las preguntas guardadas en este navegador: `undefined` mientras carga, null si nunca se guardaron. */
export function useStoredQuestions(): Question[] | null | undefined {
  const raw = useStoredValue(KEY);
  return useMemo(() => {
    if (raw == null) return raw;
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as Question[]) : [];
    } catch {
      return [];
    }
  }, [raw]);
}

export function saveQuestions(questions: Question[]) {
  writeStorage(KEY, JSON.stringify(questions));
}

/** Copia al localStorage las preguntas de ejemplo del servidor (`lib/questions.ts`). */
export async function loadExampleQuestions(password: string) {
  try {
    const res = await fetch("/api/host/questions", {
      headers: { "x-host-password": password },
      cache: "no-store",
    });
    if (res.ok) saveQuestions(await res.json());
  } catch {}
}
