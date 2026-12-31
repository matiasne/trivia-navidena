/**
 * ✏️ Preguntas de ejemplo. La primera vez que el anfitrión entra a `/host` se copian
 * al localStorage de su navegador; de ahí en más se agregan y borran desde el panel.
 *
 * - `options`: de 2 a 4 respuestas.
 * - `correct`: posición de la respuesta correcta en `options` (0 = la primera).
 * - `timeLimit`: opcional, segundos para responder (por defecto SCORING.defaultTimeLimitSec).
 *
 * Este archivo solo lo usa el servidor, así que los jugadores no pueden ver las respuestas.
 */
export interface Question {
  text: string;
  options: string[];
  correct: number;
  timeLimit?: number;
}

export const QUESTIONS: Question[] = [
  {
    text: "¿Qué país es de los primeros del mundo en recibir el Año Nuevo?",
    options: ["Japón", "Australia", "Kiribati", "Nueva Zelanda"],
    correct: 2,
  },
  {
    text: "En España, ¿cuántas uvas se comen con las campanadas de medianoche?",
    options: ["7", "10", "12", "24"],
    correct: 2,
  },
  {
    text: "¿En qué ciudad baja la famosa bola luminosa de Times Square?",
    options: ["Nueva York", "Londres", "Chicago", "Los Ángeles"],
    correct: 0,
  },
  {
    text: "¿Qué canción escocesa se canta a medianoche en muchos países de habla inglesa?",
    options: ["Jingle Bells", "Auld Lang Syne", "Amazing Grace", "Danny Boy"],
    correct: 1,
  },
  {
    text: "¿Qué dios romano de dos caras le da nombre al mes de enero?",
    options: ["Júpiter", "Marte", "Saturno", "Jano"],
    correct: 3,
  },
  {
    text: "Según la tradición, ¿de qué color es la ropa interior para atraer el amor en Año Nuevo?",
    options: ["Amarillo", "Rojo", "Blanco", "Verde"],
    correct: 1,
  },
  {
    text: "¿Qué animal del horóscopo chino corresponde al año 2027?",
    options: ["Caballo", "Dragón", "Cabra", "Mono"],
    correct: 2,
  },
  {
    text: "¿Cómo se llama la celebración de Año Nuevo en Escocia?",
    options: ["Hogmanay", "Réveillon", "Ōmisoka", "Sylvester"],
    correct: 0,
  },
  {
    text: "¿Qué papa le dio nombre al calendario que usamos hoy?",
    options: ["Juan Pablo II", "Gregorio XIII", "León X", "Pío V"],
    correct: 1,
  },
  {
    text: "En Brasil, ¿cuántas olas se saltan en el mar para pedir deseos de Año Nuevo?",
    options: ["3", "5", "7", "12"],
    correct: 2,
  },
];
