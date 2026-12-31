"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useNow, usePoll } from "@/components/hooks";
import { OPTION_STYLES } from "@/components/options";
import { clearPlayer, useStoredPlayer } from "@/components/player";
import type { PlayerView } from "@/lib/types";

export default function PlayPage() {
  const router = useRouter();
  const player = useStoredPlayer();
  // Respuesta optimista, asociada a la pregunta para que se reinicie en la siguiente.
  const [picked, setPicked] = useState<{ q: number; choice: number } | null>(null);
  const [answerError, setAnswerError] = useState<string | null>(null);

  useEffect(() => {
    if (player === null) router.replace("/");
  }, [player, router]);

  const fetcher = useCallback(async () => {
    const res = await fetch(`/api/game?playerId=${player!.id}`, { cache: "no-store" });
    if (!res.ok) throw new Error("Sin conexión");
    return (await res.json()) as PlayerView;
  }, [player]);
  const { data, error, refresh } = usePoll(player ? fetcher : null, 1000);
  const now = useNow();

  // El anfitrión lo quitó o se reinició el juego: volver a la pantalla de ingreso.
  useEffect(() => {
    if (data && !data.me) {
      clearPlayer();
      router.replace("/");
    }
  }, [data, router]);

  async function choose(choice: number) {
    if (!data || !player) return;
    setPicked({ q: data.questionIndex, choice });
    setAnswerError(null);
    const res = await fetch("/api/game", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "answer", playerId: player.id, choice }),
    });
    if (!res.ok) {
      setAnswerError((await res.json()).error ?? "No se pudo enviar");
      setPicked(null);
    }
    refresh();
  }

  if (!data || !data.me) {
    return (
      <Center>
        <p className="text-muted">{error ?? "Conectando…"}</p>
      </Center>
    );
  }

  const { me } = data;
  const header = (
    <header className="flex items-center justify-between px-4 py-3 text-sm">
      <span className="font-semibold">🥳 {me.name}</span>
      <span className="rounded-full bg-white/10 px-3 py-1 font-bold text-gold">{me.score} pts</span>
    </header>
  );

  if (data.phase === "lobby") {
    return (
      <Screen header={header}>
        <Center>
          <div className="text-7xl">🎆</div>
          <h1 className="mt-4 font-display text-4xl font-bold text-gold">¡Ya estás adentro!</h1>
          <p className="mt-3 text-lg text-muted">Mirá la pantalla, el juego empieza en breve…</p>
        </Center>
      </Screen>
    );
  }

  if (data.phase === "question" && data.question) {
    const startsIn = Math.ceil((data.startAt - now) / 1000);
    const secondsLeft = Math.max(0, Math.ceil((data.endAt - now) / 1000));
    const myChoice = data.myAnswer ?? (picked?.q === data.questionIndex ? picked.choice : null);
    const progress = `Pregunta ${data.questionIndex + 1} de ${data.totalQuestions}`;

    if (startsIn > 0) {
      return (
        <Screen header={header}>
          <Center>
            <p className="text-muted">{progress}</p>
            <p className="mt-4 text-2xl font-semibold">¡Preparados!</p>
            <div key={startsIn} className="animate-pop mt-4 font-display text-8xl font-bold text-gold">
              {startsIn}
            </div>
          </Center>
        </Screen>
      );
    }
    if (myChoice !== null) {
      const style = OPTION_STYLES[myChoice];
      return (
        <Screen header={header}>
          <Center>
            <div className={`animate-pop rounded-3xl border-4 px-8 py-6 text-5xl ${style.className}`}>
              {style.icon}
            </div>
            <p className="mt-6 text-2xl font-bold">¡Respuesta enviada!</p>
            <p className="mt-2 text-muted">{data.question.options[myChoice]}</p>
            <p className="mt-6 text-sm text-muted">Esperando a los demás… ⏳ {secondsLeft}s</p>
          </Center>
        </Screen>
      );
    }
    if (secondsLeft === 0) {
      return (
        <Screen header={header}>
          <Center>
            <div className="text-6xl">⌛</div>
            <p className="mt-4 text-2xl font-bold">¡Se acabó el tiempo!</p>
          </Center>
        </Screen>
      );
    }
    return (
      <Screen header={header}>
        <div className="flex flex-1 flex-col gap-3 px-4 pb-4">
          <div className="flex items-center justify-between text-sm text-muted">
            <span>{progress}</span>
            <span className="text-lg font-bold text-foreground">⏱ {secondsLeft}s</span>
          </div>
          <p className="text-lg font-semibold leading-snug">{data.question.text}</p>
          <div className="grid flex-1 grid-cols-1 gap-3">
            {data.question.options.map((opt, i) => (
              <button
                key={i}
                onClick={() => choose(i)}
                className={`flex min-h-20 items-center gap-3 rounded-2xl border-b-4 px-5 py-4 text-left text-xl font-bold shadow-lg transition active:scale-95 ${OPTION_STYLES[i].className}`}
              >
                <span className="text-3xl">{OPTION_STYLES[i].icon}</span>
                <span>{opt}</span>
              </button>
            ))}
          </div>
          {answerError && <p className="text-center text-red-300">{answerError}</p>}
        </div>
      </Screen>
    );
  }

  if (data.phase === "reveal" && data.result && data.question) {
    const r = data.result;
    return (
      <Screen header={header}>
        <Center>
          {r.wasCorrect ? (
            <>
              <div className="animate-pop text-8xl">✅</div>
              <h2 className="mt-4 font-display text-5xl font-bold text-emerald-300">¡Correcto!</h2>
              <p className="mt-3 text-3xl font-bold text-gold">+{r.myPoints}</p>
              {r.wasFirst && <p className="mt-3 text-lg">🥇 ¡Fuiste el primero en acertar!</p>}
            </>
          ) : (
            <>
              <div className="animate-pop text-8xl">{data.myAnswer === null ? "😴" : "❌"}</div>
              <h2 className="mt-4 font-display text-5xl font-bold text-red-300">
                {data.myAnswer === null ? "Sin respuesta" : "¡Uy, no!"}
              </h2>
              <p className="mt-4 text-muted">La respuesta correcta era</p>
              <p className="mt-1 text-xl font-bold">
                {OPTION_STYLES[r.correct].icon} {data.question.options[r.correct]}
              </p>
            </>
          )}
          {me.rank && (
            <p className="mt-8 text-muted">
              Vas <b className="text-foreground">{me.rank}°</b> de {me.total}
            </p>
          )}
        </Center>
      </Screen>
    );
  }

  if (data.phase === "scoreboard") {
    return (
      <Screen header={header}>
        <Center>
          <p className="text-muted">Tu posición</p>
          <div className="animate-pop font-display text-8xl font-bold text-gold">{me.rank}°</div>
          <p className="mt-2 text-muted">de {me.total} jugadores</p>
          <p className="mt-6 text-3xl font-bold">{me.score} pts</p>
          <p className="mt-8 text-sm text-muted">Mirá la tabla en la pantalla 👀</p>
        </Center>
      </Screen>
    );
  }

  if (data.phase === "final") {
    const medal = me.rank === 1 ? "🥇" : me.rank === 2 ? "🥈" : me.rank === 3 ? "🥉" : "🎉";
    return (
      <Screen header={header}>
        <Center>
          <div className="animate-pop text-8xl">{medal}</div>
          <h2 className="mt-4 font-display text-5xl font-bold text-gold">
            {me.rank === 1 ? "¡Ganaste!" : "¡Fin del juego!"}
          </h2>
          <p className="mt-4 text-xl">
            Terminaste <b>{me.rank}°</b> de {me.total}
          </p>
          <p className="mt-2 text-3xl font-bold">{me.score} pts</p>
          <p className="mt-8 text-lg">¡Feliz Año Nuevo! 🥂</p>
        </Center>
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      <Center>
        <p className="text-muted">Esperando…</p>
      </Center>
    </Screen>
  );
}

function Screen({ header, children }: { header: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col">
      {header}
      {children}
    </main>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
      {children}
    </div>
  );
}
