import { GameError } from "./game";

/** Envuelve un route handler para que los GameError se devuelvan como errores JSON. */
export function handle(fn: (req: Request) => Promise<unknown>) {
  return async (req: Request) => {
    try {
      return Response.json(await fn(req), { headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      if (err instanceof GameError) {
        return Response.json({ error: err.message }, { status: err.status });
      }
      console.error(err);
      return Response.json({ error: "Error del servidor" }, { status: 500 });
    }
  };
}

export function hostPassword() {
  return process.env.HOST_PASSWORD || "brindis";
}

export function requireHost(req: Request) {
  if (req.headers.get("x-host-password") !== hostPassword()) {
    throw new GameError("Contraseña incorrecta", 401);
  }
}
