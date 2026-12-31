# 🥂 Trivia de Año Nuevo

Una trivia en vivo para Año Nuevo. El anfitrión muestra las preguntas en una pantalla grande y los jugadores responden desde el celular.

- **`/host`**: la pantalla del anfitrión (con contraseña). Muestra el código QR, las preguntas, el tiempo, las respuestas y la tabla de posiciones.
- **`/`**: los jugadores entran acá (o escanean el QR), escriben su nombre y juegan.

## Editar el juego

- Preguntas: en `/host`, con el botón **✏️ Preguntas** de la sala de espera. Todas se guardan en el navegador (localStorage) y se copian a la partida al empezar el juego. La primera vez se copian ahí las de ejemplo de [`lib/questions.ts`](lib/questions.ts).
- Puntaje y tiempos: [`lib/config.ts`](lib/config.ts)

Puntaje por pregunta: **500** por responder bien, más hasta **500** por velocidad (baja de forma lineal hasta 0 al terminar el tiempo), más **200** para el primero que responde bien.

## Correrlo en local

```bash
npm install
npm run dev
```

Abrí http://localhost:3000/host (contraseña por defecto `brindis`). Para jugar con celulares en el mismo Wi-Fi, abrí la pantalla del anfitrión con la IP local de tu compu (por ejemplo `http://192.168.1.20:3000/host`), así el QR apunta a una dirección a la que los celulares pueden llegar.

## Publicarlo en Vercel

1. Subí este repo a GitHub e importalo en Vercel.
2. Agregá la variable de entorno `HOST_PASSWORD` con tu propia contraseña.
3. Desplegá y abrí `https://<tu-app>.vercel.app/host` en la compu conectada al proyector.

No hace falta ninguna base de datos.

## Cómo funciona

No hay base de datos. Toda la partida (jugadores, respuestas, puntajes y preguntas) se guarda en el localStorage del navegador donde está abierto `/host`, y ahí se aplican todos los cambios.

Los celulares no pueden leer el localStorage de otro navegador, así que el servidor hace de puente. La pestaña del anfitrión le manda una copia de la partida cada un segundo. El servidor la tiene solo en memoria, se la muestra a los celulares (que también consultan cada un segundo) y le pasa al anfitrión los jugadores que entran y las respuestas. Si el servidor se reinicia no se pierde nada: recibe la partida de nuevo en la siguiente sincronización.

Por eso:

- **Dejá la pestaña de `/host` abierta y a la vista durante todo el juego.** Si se cierra, el juego no avanza. Al abrirla de nuevo en el mismo navegador sigue donde estaba.
- Si borrás los datos de ese navegador, se pierde la partida.
- En Vercel cada instancia del servidor tiene su propia memoria. Con el tráfico de una fiesta suele haber una sola y anda bien, pero no está garantizado: si hay más de una, los celulares pueden ver datos atrasados. Correrlo en local, con todos en el mismo Wi-Fi, es lo más confiable.

Los tiempos de respuesta se miden en el servidor. Cada pregunta arranca con una cuenta regresiva de 3 segundos para que todos los celulares la muestren al mismo tiempo.

Flujo: sala de espera → pregunta → respuesta correcta → tabla de posiciones → … → podio final. La respuesta se revela sola cuando se acaba el tiempo o cuando respondieron todos. **Reiniciar** borra a todos los jugadores y empieza de nuevo.
