/** Reglas de puntaje. Cambialas a gusto. */
export const SCORING = {
  /** Puntos por cualquier respuesta correcta. */
  correct: 500,
  /** Puntos extra por responder rápido: bonus completo a los 0s, nada al límite de tiempo. */
  speedBonusMax: 500,
  /** Puntos extra para el primer jugador que responde bien. */
  firstBonus: 200,
  /** Segundos para responder cuando una pregunta no define su propio `timeLimit`. */
  defaultTimeLimitSec: 60,
  /** Cuenta regresiva de "¡Preparados!" antes de cada pregunta, para que todos los celulares la muestren a la vez. */
  countdownMs: 3000,
  /** Se aceptan respuestas hasta este tiempo después del límite, para absorber demoras de red. */
  graceMs: 1500,
};
