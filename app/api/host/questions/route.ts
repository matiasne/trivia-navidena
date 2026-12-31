import { handle, requireHost } from "@/lib/http";
import { QUESTIONS } from "@/lib/questions";

/** Preguntas de ejemplo, para que el anfitrión las copie al localStorage de su navegador. */
export const GET = handle(async (req) => {
  requireHost(req);
  return QUESTIONS;
});
