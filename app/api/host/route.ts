import { hostAction, hostView, type HostAction } from "@/lib/game";
import { handle, requireHost } from "@/lib/http";

export const GET = handle(async (req) => {
  requireHost(req);
  return hostView();
});

export const POST = handle(async (req) => {
  requireHost(req);
  const { action, playerId, questions } = (await req.json()) as {
    action: HostAction;
    playerId?: string;
    questions?: unknown;
  };
  await hostAction(action, { playerId, questions });
  return hostView();
});
