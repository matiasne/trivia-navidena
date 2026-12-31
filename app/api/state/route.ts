import { playerView } from "@/lib/game";
import { handle } from "@/lib/http";

export const GET = handle(async (req) => {
  const playerId = new URL(req.url).searchParams.get("playerId") ?? "";
  return playerView(playerId);
});
