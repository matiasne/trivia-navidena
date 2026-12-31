"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { useNow, useOrigin, usePoll, useStoredValue, writeStorage } from "@/components/hooks";
import { OPTION_STYLES } from "@/components/options";
import { loadExampleQuestions, useStoredQuestions } from "@/components/questions";
import { QuestionsPanel } from "@/components/QuestionsPanel";
import type { HostAction } from "@/lib/game";
import type { HostView, RankedPlayer } from "@/lib/types";

const PW_KEY = "trivia-host-password";

export default function HostPage() {
  const password = useStoredValue(PW_KEY);
  const logout = useCallback(() => writeStorage(PW_KEY, null), []);

  if (password === undefined) return null;
  if (!password) return <Login onLogin={(pw) => writeStorage(PW_KEY, pw)} />;
  return <Host password={password} onLogout={logout} />;
}

function Login({ onLogin }: { onLogin: (pw: string) => void }) {
  const [pw, setPw] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/host", { headers: { "x-host-password": pw }, cache: "no-store" });
    if (res.ok) onLogin(pw);
    else setError("Contraseña incorrecta");
  }

  return (
    <main className="flex flex-1 items-center justify-center px-4">
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-3 text-center">
        <h1 className="font-display text-4xl font-bold text-gold">Panel del anfitrión</h1>
        <input
          type="password"
          autoFocus
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          placeholder="Contraseña"
          className="rounded-xl border-2 border-white/20 bg-white/10 px-4 py-3 text-center text-lg focus:border-gold focus:outline-none"
        />
        <button className="rounded-xl bg-gold px-4 py-3 text-lg font-bold text-background">Entrar</button>
        {error && <p className="text-red-300">{error}</p>}
      </form>
    </main>
  );
}

function Host({ password, onLogout }: { password: string; onLogout: () => void }) {
  const now = useNow();
  const joinUrl = useOrigin();
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [editing, setEditing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const questions = useStoredQuestions();
  const autoRevealed = useRef<number | null>(null);

  const fetcher = useCallback(async () => {
    const res = await fetch("/api/host", {
      headers: { "x-host-password": password },
      cache: "no-store",
    });
    if (res.status === 401) {
      onLogout();
      return null;
    }
    if (!res.ok) throw new Error((await res.json()).error ?? "Error");
    return (await res.json()) as HostView;
  }, [password, onLogout]);
  const { data, error, refresh } = usePoll(fetcher, 1000);

  const act = useCallback(
    async (action: HostAction, playerId?: string) => {
      setBusy(true);
      try {
        const res = await fetch("/api/host", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-host-password": password },
          body: JSON.stringify({
            action,
            playerId,
            // Las preguntas viven en el localStorage de este navegador: el servidor las recibe al empezar.
            questions: action === "start" ? (questions ?? []) : undefined,
          }),
        });
        setActionError(res.ok ? null : ((await res.json()).error ?? "Error"));
      } finally {
        setBusy(false);
        refresh();
      }
    },
    [password, refresh, questions],
  );

  // Primera vez en este navegador: copiar al localStorage las preguntas de ejemplo.
  useEffect(() => {
    if (questions === null) loadExampleQuestions(password);
  }, [questions, password]);

  // Revelar automáticamente cuando se acaba el tiempo o respondieron todos.
  const latest = useRef({ data, act });
  useEffect(() => {
    latest.current = { data, act };
  });
  useEffect(() => {
    const id = setInterval(() => {
      const { data, act } = latest.current;
      if (!data || data.phase !== "question") return;
      if (autoRevealed.current === data.questionIndex) return;
      const now = Date.now();
      const timeUp = now >= data.endAt;
      const allIn = data.players.length > 0 && data.answered >= data.players.length;
      if (now >= data.startAt && (timeUp || allIn)) {
        autoRevealed.current = data.questionIndex;
        act("reveal");
      }
    }, 250);
    return () => clearInterval(id);
  }, []);

  if (!data) {
    return (
      <main className="flex flex-1 items-center justify-center text-muted">
        {error ?? "Cargando…"}
      </main>
    );
  }

  const shortUrl = joinUrl.replace(/^https?:\/\//, "");

  return (
    <main className="flex flex-1 flex-col px-6 py-4 lg:px-12">
      <header className="flex items-center justify-between gap-4 text-sm text-muted">
        <span className="font-display text-2xl font-bold text-gold">🥂 Trivia de Año Nuevo</span>
        <div className="flex items-center gap-4">
          {data.phase !== "lobby" && (
            <span>
              Entrá en <b className="text-foreground">{shortUrl}</b>
            </span>
          )}
          <span>👥 {data.players.length}</span>
          {data.phase === "lobby" && (
            <button onClick={() => setEditing(!editing)} className="rounded bg-white/10 px-2 py-1">
              ✏️ Preguntas ({questions?.length ?? 0})
            </button>
          )}
          {confirmReset ? (
            <span className="flex items-center gap-2">
              ¿Borrar todo?
              <button
                onClick={() => {
                  setConfirmReset(false);
                  setEditing(false);
                  autoRevealed.current = null;
                  act("reset");
                }}
                className="rounded bg-red-600 px-2 py-1 text-foreground"
              >
                Sí
              </button>
              <button onClick={() => setConfirmReset(false)} className="rounded bg-white/10 px-2 py-1">
                No
              </button>
            </span>
          ) : (
            <button onClick={() => setConfirmReset(true)} className="rounded bg-white/10 px-2 py-1">
              Reiniciar
            </button>
          )}
        </div>
      </header>

      {(actionError ?? error) && <p className="mt-2 text-center text-red-300">{actionError ?? error}</p>}

      <div className="flex flex-1 flex-col py-6">
        {data.phase === "lobby" &&
          (editing ? (
            <QuestionsPanel
              onClose={() => setEditing(false)}
              onLoadExamples={() => loadExampleQuestions(password)}
            />
          ) : (
            <Lobby data={data} joinUrl={joinUrl} shortUrl={shortUrl} onKick={(id) => act("kick", id)} />
          ))}
        {data.phase === "question" && <QuestionScreen data={data} now={now} />}
        {data.phase === "reveal" && <RevealScreen data={data} />}
        {data.phase === "scoreboard" && <Scoreboard players={data.players} withDelta />}
        {data.phase === "final" && <Final players={data.players} />}
      </div>

      <footer className="flex justify-end">
        <Controls data={data} now={now} busy={busy} act={act} />
      </footer>
    </main>
  );
}

function Controls({
  data,
  now,
  busy,
  act,
}: {
  data: HostView & { startAt: number };
  now: number;
  busy: boolean;
  act: (a: HostAction) => void;
}) {
  const btn =
    "rounded-2xl bg-gold px-8 py-4 text-xl font-bold text-background shadow-lg shadow-black/40 transition hover:brightness-110 active:scale-95 disabled:opacity-50";
  const last = data.questionIndex + 1 >= data.totalQuestions;
  switch (data.phase) {
    case "lobby":
      return (
        <button className={btn} disabled={busy || data.players.length === 0} onClick={() => act("start")}>
          Empezar ▶
        </button>
      );
    case "question":
      return (
        <button className={btn} disabled={busy || now < data.startAt} onClick={() => act("reveal")}>
          Mostrar respuesta
        </button>
      );
    case "reveal":
      return (
        <button className={btn} disabled={busy} onClick={() => act("scoreboard")}>
          Ver puntajes 🏆
        </button>
      );
    case "scoreboard":
      return (
        <button className={btn} disabled={busy} onClick={() => act("next")}>
          {last ? "Resultado final 🎉" : "Siguiente pregunta ▶"}
        </button>
      );
    default:
      return null;
  }
}

function Lobby({
  data,
  joinUrl,
  shortUrl,
  onKick,
}: {
  data: HostView;
  joinUrl: string;
  shortUrl: string;
  onKick: (id: string) => void;
}) {
  return (
    <div className="grid flex-1 items-center gap-10 lg:grid-cols-[auto_1fr]">
      <div className="flex flex-col items-center gap-4">
        <div className="rounded-3xl bg-white p-5 shadow-2xl">
          {joinUrl && <QRCodeSVG value={joinUrl} size={300} />}
        </div>
        <p className="text-lg text-muted">Escaneá o entrá en</p>
        <p className="text-3xl font-bold">{shortUrl}</p>
      </div>
      <div>
        <h1 className="font-display text-6xl font-bold text-gold">¡Sumate a la trivia!</h1>
        <p className="mt-2 text-xl text-muted">
          {data.players.length === 0
            ? "Esperando jugadores…"
            : `${data.players.length} jugador${data.players.length === 1 ? "" : "es"} listo${data.players.length === 1 ? "" : "s"}`}
        </p>
        <ul className="mt-6 flex flex-wrap gap-3">
          {data.players.map((p) => (
            <li key={p.id} className="animate-pop group flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-xl">
              {p.name}
              <button
                onClick={() => onKick(p.id)}
                title="Quitar jugador"
                className="hidden text-sm text-muted hover:text-red-300 group-hover:inline"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function QuestionScreen({ data, now }: { data: HostView & { startAt: number; endAt: number }; now: number }) {
  const q = data.question!;
  const startsIn = Math.ceil((data.startAt - now) / 1000);
  const secondsLeft = Math.max(0, Math.ceil((data.endAt - now) / 1000));

  return (
    <div className="flex flex-1 flex-col gap-8">
      <div className="flex items-center justify-between text-xl text-muted">
        <span>
          Pregunta {data.questionIndex + 1} / {data.totalQuestions}
        </span>
        <span>
          {data.answered} / {data.players.length} respondieron
        </span>
      </div>
      <h2 className="text-center text-4xl font-bold leading-tight lg:text-5xl">{q.text}</h2>
      {startsIn > 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center">
          <p className="text-2xl text-muted">¡Preparados!</p>
          <div key={startsIn} className="animate-pop font-display text-[10rem] font-bold leading-none text-gold">
            {startsIn}
          </div>
        </div>
      ) : (
        <>
          <div className="flex justify-center">
            <div
              className={`flex h-28 w-28 items-center justify-center rounded-full border-8 text-5xl font-bold ${secondsLeft <= 5 ? "border-red-500 text-red-300" : "border-gold"}`}
            >
              {secondsLeft}
            </div>
          </div>
          <OptionsGrid options={q.options} />
        </>
      )}
    </div>
  );
}

function OptionsGrid({
  options,
  correct,
  counts,
}: {
  options: string[];
  correct?: number;
  counts?: number[];
}) {
  const max = counts ? Math.max(1, ...counts) : 1;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {options.map((opt, i) => {
        const dim = correct !== undefined && i !== correct;
        return (
          <div
            key={i}
            className={`relative flex items-center gap-4 overflow-hidden rounded-2xl border-b-8 px-6 py-5 text-3xl font-bold shadow-xl transition ${OPTION_STYLES[i].className} ${dim ? "opacity-35" : ""} ${correct === i ? "ring-8 ring-gold" : ""}`}
          >
            {counts && (
              <div
                className="absolute inset-y-0 left-0 bg-black/20"
                style={{ width: `${(counts[i] / max) * 100}%` }}
              />
            )}
            <span className="relative text-4xl">{OPTION_STYLES[i].icon}</span>
            <span className="relative flex-1">{opt}</span>
            {counts && <span className="relative text-2xl">{counts[i]}</span>}
            {correct === i && <span className="relative text-4xl">✓</span>}
          </div>
        );
      })}
    </div>
  );
}

function RevealScreen({ data }: { data: HostView }) {
  const q = data.question!;
  const r = data.round!;
  return (
    <div className="flex flex-1 flex-col gap-8">
      <div className="text-xl text-muted">
        Pregunta {data.questionIndex + 1} / {data.totalQuestions}
      </div>
      <h2 className="text-center text-4xl font-bold leading-tight lg:text-5xl">{q.text}</h2>
      <OptionsGrid options={q.options} correct={r.correct} counts={r.counts} />
      <div className="flex flex-wrap justify-center gap-8 text-2xl">
        <span>
          ✅ {r.correctCount} de {r.answered} acertaron
        </span>
        {r.first && (
          <span className="animate-pop">
            🥇 Primero: <b className="text-gold">{r.first.name}</b> ({(r.first.ms / 1000).toFixed(1)}s)
          </span>
        )}
      </div>
    </div>
  );
}

function Scoreboard({ players, withDelta }: { players: RankedPlayer[]; withDelta?: boolean }) {
  const top = players.slice(0, 10);
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col">
      <h2 className="text-center font-display text-6xl font-bold text-gold">Tabla de posiciones</h2>
      <ol className="mt-8 flex flex-col gap-3">
        {top.map((p, i) => (
          <li
            key={p.id}
            style={{ animationDelay: `${i * 60}ms` }}
            className={`animate-pop flex items-center gap-4 rounded-2xl px-6 py-3 text-2xl ${p.rank === 1 ? "bg-gold/25" : "bg-white/10"}`}
          >
            <span className="w-12 text-center font-bold text-muted">{medal(p.rank)}</span>
            <span className="flex-1 font-semibold">{p.name}</span>
            {withDelta && p.lastPoints > 0 && (
              <span className="text-lg text-emerald-300">+{p.lastPoints}</span>
            )}
            <span className="w-28 text-right font-bold tabular-nums">{p.score}</span>
          </li>
        ))}
      </ol>
      {players.length > top.length && (
        <p className="mt-4 text-center text-muted">y {players.length - top.length} más…</p>
      )}
    </div>
  );
}

function Final({ players }: { players: RankedPlayer[] }) {
  const podium = [players[1], players[0], players[2]];
  const heights = ["h-40", "h-56", "h-28"];
  return (
    <div className="flex flex-1 flex-col items-center">
      <h2 className="font-display text-7xl font-bold text-gold">¡Feliz Año Nuevo! 🎆</h2>
      <div className="mt-10 flex items-end gap-6">
        {podium.map((p, i) =>
          p ? (
            <div key={p.id} className="animate-pop flex w-48 flex-col items-center" style={{ animationDelay: `${[400, 900, 0][i]}ms` }}>
              <span className="text-6xl">{medal(p.rank)}</span>
              <span className="mt-2 text-center text-3xl font-bold">{p.name}</span>
              <span className="text-xl text-muted">{p.score} pts</span>
              <div className={`mt-3 w-full rounded-t-2xl ${heights[i]} ${["bg-slate-300/70", "bg-gold", "bg-amber-700/80"][i]}`} />
            </div>
          ) : (
            <div key={i} className="w-48" />
          ),
        )}
      </div>
      {players.length > 3 && (
        <ol className="mt-10 grid w-full max-w-3xl gap-2 sm:grid-cols-2">
          {players.slice(3).map((p) => (
            <li key={p.id} className="flex justify-between rounded-xl bg-white/10 px-4 py-2 text-lg">
              <span>
                {p.rank}. {p.name}
              </span>
              <span className="tabular-nums">{p.score}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function medal(rank: number) {
  return rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `${rank}`;
}
