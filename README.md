# 🥂 Trivia de Año Nuevo

Una trivia en vivo para Año Nuevo. El anfitrión muestra las preguntas en una pantalla grande y los jugadores responden desde el celular.

- **`/host`**: la pantalla del anfitrión (con contraseña). Muestra el código QR, las preguntas, el tiempo, las respuestas y la tabla de posiciones.
- **`/`**: los jugadores entran acá (o escanean el QR), escriben su nombre y juegan.

## Editar el juego

- Preguntas: en `/host`, con el botón **✏️ Preguntas** de la sala de espera. Todas se guardan en el navegador (localStorage) y se mandan al servidor al empezar el juego. La primera vez se copian ahí las de ejemplo de [`lib/questions.ts`](lib/questions.ts).
- Puntaje y tiempos: [`lib/config.ts`](lib/config.ts)

Puntaje por pregunta: **500** por responder bien, más hasta **500** por velocidad (baja de forma lineal hasta 0 al terminar el tiempo), más **200** para el primero que responde bien.

## Correrlo en local

```bash
npm install
npm run dev
```

Abrí http://localhost:3000/host (contraseña por defecto `brindis`). Sin las variables de Redis, el estado del juego se guarda en memoria, que alcanza para probar. Para jugar con celulares en el mismo Wi-Fi, abrí la pantalla del anfitrión con la IP local de tu compu (por ejemplo `http://192.168.1.20:3000/host`), así el QR apunta a una dirección a la que los celulares pueden llegar.

## Publicarlo en Vercel

1. Subí este repo a GitHub e importalo en Vercel.
2. En el proyecto de Vercel, andá a **Storage → Create Database → Upstash (Redis)** y conectala. El plan gratis alcanza. Esto agrega `KV_REST_API_URL` y `KV_REST_API_TOKEN`.
3. Agregá la variable de entorno `HOST_PASSWORD` con tu propia contraseña.
4. Volvé a desplegar. Abrí `https://<tu-app>.vercel.app/host` en la compu conectada al proyector.

## Cómo funciona

Las funciones serverless de Vercel no pueden mantener WebSockets abiertos, así que los celulares y el anfitrión consultan la API cada un segundo, y todo el estado del juego vive en Redis. Los tiempos de respuesta se miden en el servidor. Cada pregunta arranca con una cuenta regresiva de 3 segundos para que todos los celulares la muestren al mismo tiempo.

Flujo: sala de espera → pregunta → respuesta correcta → tabla de posiciones → … → podio final. La respuesta se revela sola cuando se acaba el tiempo o cuando respondieron todos. **Reiniciar** borra a todos los jugadores y empieza de nuevo.
