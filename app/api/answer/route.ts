import { answer } from "@/lib/game";
import { handle } from "@/lib/http";

export const POST = handle(async (req) => {
  const { playerId, choice } = await req.json();
  return answer(String(playerId ?? ""), Number(choice));
});
