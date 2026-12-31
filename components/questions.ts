"use client";

import { useMemo } from "react";
import type { Question } from "@/lib/questions";
import { useStoredValue, writeStorage } from "./hooks";

const KEY = "trivia-questions";

/** Las preguntas que el anfitrión cargó en este navegador ([] mientras carga o si no hay). */
export function useStoredQuestions(): Question[] {
  const raw = useStoredValue(KEY);
  return useMemo(() => {
    try {
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as Question[]) : [];
    } catch {
      return [];
    }
  }, [raw]);
}

export function saveQuestions(questions: Question[]) {
  writeStorage(KEY, questions.length ? JSON.stringify(questions) : null);
}
