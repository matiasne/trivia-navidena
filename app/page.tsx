"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { savePlayer, useStoredPlayer } from "@/components/player";

export default function JoinPage() {
  const router = useRouter();
  const stored = useStoredPlayer();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Ya se unió desde este celular: directo al juego.
  useEffect(() => {
    if (stored) router.replace("/play");
  }, [stored, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/game", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "join", name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      savePlayer({ id: data.id, name: data.name });
      router.push("/play");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo entrar");
      setLoading(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm text-center">
        <div className="text-6xl">🥂</div>
        <h1 className="mt-2 font-display text-5xl font-bold text-gold">Trivia de Año Nuevo</h1>
        <p className="mt-3 text-muted">Escribí tu nombre para jugar</p>
        <form onSubmit={submit} className="mt-8 flex flex-col gap-3">
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={20}
            placeholder="Tu nombre"
            autoComplete="nickname"
            className="rounded-2xl border-2 border-white/20 bg-white/10 px-5 py-4 text-center text-xl text-foreground placeholder:text-white/40 focus:border-gold focus:outline-none"
          />
          <button
            disabled={loading || !name.trim()}
            className="rounded-2xl bg-gold px-5 py-4 text-background text-xl font-bold shadow-lg shadow-black/40 transition active:scale-95 disabled:opacity-50"
          >
            {loading ? "Entrando…" : "¡Jugar! 🎉"}
          </button>
          {error && <p className="text-red-300">{error}</p>}
        </form>
      </div>
    </main>
  );
}
