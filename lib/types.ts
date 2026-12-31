// Lo que muestran las pantallas: la de los jugadores (sin respuestas correctas) y la del anfitrión.

export type Phase = "lobby" | "question" | "reveal" | "scoreboard" | "final";

export interface PublicQuestion {
  text: string;
  options: string[];
}

export interface RankedPlayer {
  id: string;
  name: string;
  score: number;
  rank: number;
  /** Puntos ganados en la última pregunta revelada. */
  lastPoints: number;
}

export interface RoundSummary {
  correct: number;
  counts: number[];
  answered: number;
  correctCount: number;
  first: { name: string; ms: number } | null;
}

export interface PlayerView {
  phase: Phase;
  questionIndex: number;
  totalQuestions: number;
  question: PublicQuestion | null;
  startsInMs: number;
  remainingMs: number;
  me: { id: string; name: string; score: number; rank: number | null; total: number } | null;
  myAnswer: number | null;
  result: { correct: number; myPoints: number; wasCorrect: boolean; wasFirst: boolean } | null;
}

export interface HostView {
  phase: Phase;
  questionIndex: number;
  totalQuestions: number;
  question: (PublicQuestion & { correct: number }) | null;
  /** Cuándo abre y cuándo cierra la pregunta actual (ms, reloj del anfitrión); 0 fuera de una pregunta. */
  startAt: number;
  endAt: number;
  answered: number;
  players: RankedPlayer[];
  round: RoundSummary | null;
}
