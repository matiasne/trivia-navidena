import { join } from "@/lib/game";
import { handle } from "@/lib/http";

export const POST = handle(async (req) => {
  const { name, playerId } = await req.json();
  return join(String(name ?? ""), playerId ? String(playerId) : undefined);
});
