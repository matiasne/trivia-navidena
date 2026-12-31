import { GameError, isGameState } from "@/lib/game";
import { handle, requireHost } from "@/lib/http";
import { answer, join, sync, view } from "@/lib/relay";

// Todo lo que toca la partida pasa por esta única ruta: así corre en una sola
// función del servidor y la memoria de `lib/relay.ts` es la misma para todos.

export const GET = handle(async (req) => {
  const playerId = new URL(req.url).searchParams.get("playerId") ?? "";
  return view(playerId);
});

export const POST = handle(async (req) => {
  const body = await req.json();
  switch (body?.type) {
    case "join":
      return join(String(body.name ?? ""), body.playerId ? String(body.playerId) : undefined);
    case "answer":
      return answer(String(body.playerId ?? ""), Number(body.choice));
    case "sync": {
      requireHost(req);
      const state: unknown = body.state ?? null;
      if (state !== null && !isGameState(state)) throw new GameError("Partida inválida");
      return sync(state);
    }
    default:
      throw new GameError("Acción desconocida");
  }
});
