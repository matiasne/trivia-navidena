"use client";

import { useRef, useState } from "react";
import { OPTION_STYLES } from "./options";
import { saveQuestions, useStoredQuestions } from "./questions";

const EMPTY_OPTIONS = OPTION_STYLES.map(() => "");
const MIN_OPTIONS = 2;

/** Panel del anfitrión para cargar preguntas. Se guardan en el localStorage de este navegador. */
export function QuestionsPanel({
  onClose,
  onLoadExamples,
}: {
  onClose: () => void;
  onLoadExamples: () => void;
}) {
  const questions = useStoredQuestions() ?? [];
  const [text, setText] = useState("");
  const [options, setOptions] = useState(EMPTY_OPTIONS);
  const [correct, setCorrect] = useState<number | null>(null);
  const textRef = useRef<HTMLInputElement>(null);

  const trimmed = options.map((o) => o.trim());
  const valid =
    text.trim() !== "" &&
    trimmed.filter(Boolean).length >= MIN_OPTIONS &&
    correct !== null &&
    trimmed[correct] !== "";

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    // Las opciones vacías se descartan, así que la posición de la correcta se recalcula.
    const kept = trimmed.map((option, i) => ({ option, i })).filter(({ option }) => option);
    saveQuestions([
      ...questions,
      {
        text: text.trim(),
        options: kept.map(({ option }) => option),
        correct: kept.findIndex(({ i }) => i === correct),
      },
    ]);
    setText("");
    setOptions(EMPTY_OPTIONS);
    setCorrect(null);
    textRef.current?.focus();
  }

  const input =
    "rounded-xl border-2 border-white/20 bg-white/10 px-4 py-3 text-lg placeholder:text-white/40 focus:border-gold focus:outline-none";

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-5xl font-bold text-gold">Preguntas</h1>
          <p className="mt-2 text-muted">Se guardan en este navegador y se usan al empezar el juego.</p>
        </div>
        <button onClick={onClose} className="shrink-0 rounded-xl bg-white/10 px-4 py-2 hover:bg-white/20">
          ← Volver a la sala
        </button>
      </div>

      <div className="grid items-start gap-10 lg:grid-cols-2">
        <form onSubmit={add} className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Nueva pregunta</h2>
          <input
            ref={textRef}
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={200}
            placeholder="Escribí la pregunta"
            aria-label="Pregunta"
            className={input}
          />
          {options.map((option, i) => (
            <div key={i} className="flex items-center gap-3">
              <input
                type="radio"
                name="correct"
                checked={correct === i}
                onChange={() => setCorrect(i)}
                aria-label={`La opción ${i + 1} es la correcta`}
                title="Marcar como correcta"
                className="h-6 w-6 shrink-0 accent-gold"
              />
              <span className="text-2xl">{OPTION_STYLES[i].icon}</span>
              <input
                value={option}
                onChange={(e) => setOptions(options.map((o, j) => (j === i ? e.target.value : o)))}
                maxLength={80}
                placeholder={`Opción ${i + 1}${i >= MIN_OPTIONS ? " (opcional)" : ""}`}
                aria-label={`Opción ${i + 1}`}
                className={`${input} min-w-0 flex-1`}
              />
            </div>
          ))}
          <p className="text-sm text-muted">
            Completá al menos {MIN_OPTIONS} opciones y marcá con el círculo cuál es la correcta.
          </p>
          <button
            disabled={!valid}
            className="rounded-xl bg-gold px-4 py-3 text-lg font-bold text-background transition hover:brightness-110 active:scale-95 disabled:opacity-50"
          >
            Agregar pregunta
          </button>
        </form>

        <div>
          <h2 className="text-xl font-bold">Cargadas ({questions.length})</h2>
          {questions.length === 0 ? (
            <div className="mt-3 flex flex-col items-start gap-3">
              <p className="text-muted">Todavía no hay ninguna pregunta.</p>
              <button onClick={onLoadExamples} className="rounded-xl bg-white/10 px-4 py-2 hover:bg-white/20">
                Cargar las de ejemplo
              </button>
            </div>
          ) : (
            <ol className="mt-3 flex flex-col gap-3">
              {questions.map((q, i) => (
                <li key={i} className="rounded-2xl bg-white/10 px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-lg font-semibold">
                      {i + 1}. {q.text}
                    </p>
                    <button
                      onClick={() => saveQuestions(questions.filter((_, j) => j !== i))}
                      title="Borrar pregunta"
                      aria-label={`Borrar la pregunta ${i + 1}`}
                      className="text-muted hover:text-red-300"
                    >
                      ✕
                    </button>
                  </div>
                  <ul className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
                    {q.options.map((option, j) => (
                      <li key={j} className={j === q.correct ? "font-bold text-gold" : "text-muted"}>
                        {OPTION_STYLES[j].icon} {option}
                        {j === q.correct && " ✓"}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}
