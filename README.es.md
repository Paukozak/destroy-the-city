<a href="https://www.reddit.com/r/destroy_the_city_dev/comments/1yfgk5h/destroy_the_city_day_003_across_the_road/">
  <img src="docs/readme/banner.png" alt="DESTROY_THE_CITY.EXE. Destroy the City, una ciudad nueva cada día: un horizonte de píxeles en llamas con una gran explosión" width="100%">
</a>

<br>
<br>

<p align="center">
  <a href="https://www.reddit.com/r/destroy_the_city_dev/comments/1yfgk5h/destroy_the_city_day_003_across_the_road/"><img src="https://img.shields.io/badge/JUGAR%20EN%20REDDIT-f47b2a?style=for-the-badge" alt="Jugar en Reddit"></a>
  &nbsp;
  <a href="https://www.reddit.com/r/destroy_the_city_dev/"><img src="https://img.shields.io/badge/r%2Fdestroy__the__city__dev-5ed4c6?style=for-the-badge" alt="r/destroy_the_city_dev"></a>
</p>

<p align="center">
  <a href="README.md"><img src="https://img.shields.io/badge/ENGLISH-0E0E12?style=for-the-badge" alt="English"></a>
  <a href="README.es.md"><img src="https://img.shields.io/badge/ESPA%C3%91OL-E84A7F?style=for-the-badge" alt="Español"></a>
</p>

<p align="center">
  <a href="#cómo-se-juega">Cómo se juega</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="#las-herramientas">Herramientas</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="#la-ciudad">La ciudad</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="#una-ciudad-nueva-cada-día">Sistema diario</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="#bajo-el-capó">Bajo el capó</a>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="#cómo-ejecutarlo">Ejecución</a>
</p>

<p align="center">
  <img src="https://github.com/Paukozak/destroy-the-city/actions/workflows/ci.yaml/badge.svg" alt="Estado del CI">
  <img src="https://img.shields.io/badge/Devvit%20Web-1b1446?style=flat-square&logo=reddit" alt="Devvit Web">
  <img src="https://img.shields.io/badge/React%2019-1b1446?style=flat-square&logo=react" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-1b1446?style=flat-square&logo=typescript" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite-1b1446?style=flat-square&logo=vite" alt="Vite">
  <img src="https://img.shields.io/badge/Hono-1b1446?style=flat-square&logo=hono" alt="Hono">
  <img src="https://img.shields.io/badge/Redis-1b1446?style=flat-square&logo=redis" alt="Redis">
</p>

Destroy the City es un juego de puzzles diario que vive dentro de un post de Reddit. Cada día hay una ciudad de píxeles de 12x12 y una misión nuevas. Tienes tres herramientas y **un** intento puntuado para planear la reacción en cadena perfecta: coloca tus herramientas, presiona GO y mira cómo se propaga el fuego, explotan los tanques y se inundan las torres de agua. Después compara tu plan con el resto de la comunidad.

La ciudad tiene solo edificios e infraestructura. No hay personas ni víctimas, solo un tono juguetón y retro, al estilo de los 90.

<p align="center">
  <img src="docs/readme/gameplay.webp" alt="Una partida completa del Día 003: una Spark junto a un Tank, una línea de Dozer que protege el Hospital, un Wind hacia el este y la reacción en cadena que hace explotar todos los Tanks" width="100%">
</p>

<img src="docs/readme/stats.webp" alt="Ciudad de píxeles de 12x12, 3 herramientas por día, 1 intento puntuado, 5 días hechos a mano, 0 personas heridas" width="100%">

## Cómo se juega

1. Abre el post del día y lee la misión, por ejemplo "blow up every tank, save the hospital" (haz explotar todos los tanques y salva el hospital).
2. Elige una de tus 3 herramientas y presiona el tablero. Una vista previa de la superficie muestra dónde caerá. Arrastra para apuntar, suelta sobre el tablero para colocarla o suelta fuera para cancelar.
3. Presiona **GO**. La reacción en cadena se desarrolla tick a tick.
4. Obtén tu puntaje y el resultado de la misión, y luego mira el mapa de calor de la comunidad, tu racha y una tarjeta para compartir.

Solo se puntúa tu **primer** intento del día. Después, TRY AGAIN te permite seguir experimentando solo por diversión.

<table>
  <tr>
    <td width="50%" valign="top">
      <br>
      <img src="docs/readme/mission.webp" alt="Tablero del Día 003 con la misión: haz explotar todos los tanques, salva el hospital">
      <h3>La misión</h3>
      Cada día tiene su propio objetivo, con contadores en vivo que cuentan tanques, depósitos o edificios mientras el fuego se propaga.
      <br><br>
    </td>
    <td width="50%" valign="top">
      <br>
      <img src="docs/readme/aim.webp" alt="Apuntando un Meteor en el Día 004: el cráter de 3x3 y su anillo de onda expansiva se dibujan sobre el tablero">
      <h3>Apunta antes de golpear</h3>
      La vista previa dibuja exactamente lo que va a golpear la herramienta, con el mismo código que usa el motor.
      <br><br>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <br>
      <img src="docs/readme/chain.webp" alt="Un Tank explota a mitad de la partida y enciende el anillo de celdas que lo rodea">
      <h3>Reacciones en cadena</h3>
      Una chispa llega a un tanque, el tanque explota y enciende la manzana siguiente. Planea la cadena, no el fuego.
      <br><br>
    </td>
    <td width="50%" valign="top">
      <br>
      <img src="docs/readme/result.webp" alt="Tarjeta de resultado: misión cumplida, celdas destruidas por tipo, bonus de misión y un total de 102">
      <h3>Tarjeta de puntaje</h3>
      Cada celda destruida suma su valor, y una misión aprobada suma 50 más.
      <br><br>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <br>
      <img src="docs/readme/community.webp" alt="Pestaña de la comunidad con un mapa de calor rosa de dónde colocaron sus herramientas los jugadores, con datos de ejemplo">
      <h3>Mapa de calor de la comunidad</h3>
      Después de tu intento puntuado, mira dónde colocaron sus herramientas todos los demás y cuántos aprobaron.
      <br><br>
    </td>
    <td width="50%" valign="top">
      <br>
      <img src="docs/readme/share.webp" alt="Tarjeta para compartir con el día, el puntaje, la racha y un mapa de colores de la ciudad destruida">
      <h3>Tarjeta para compartir</h3>
      Una tarjeta corta con tu resultado y un mapa diminuto de tus ruinas, para pegar como comentario debajo del post del día.
      <br><br>
    </td>
  </tr>
</table>

<p align="center"><sub>La racha, la cantidad de jugadores y el mapa de calor de estas capturas provienen de una vista previa local con datos de ejemplo.</sub></p>

### En tu teléfono

<p align="center">
  <img src="docs/readme/phones.webp" alt="Tres pantallas de teléfono del Día 004: apuntando un Meteor, la partida en curso y la tarjeta de puntaje" width="90%">
</p>

El juego está pensado primero para el tacto: presiona, arrastra para apuntar y suelta para colocar. Toca una herramienta ya colocada para levantarla y moverla. Se probó en un teléfono real dentro de la app de Reddit.

## Las herramientas

<img src="docs/readme/tools.webp" alt="Las cinco herramientas: Spark enciende una celda, Meteor destruye 3x3 con una onda expansiva, Rain moja 3x3, Dozer aplasta una línea de 3 y Wind deja que el fuego salte un camino" width="100%">

Cada día define un set fijo de 3 usos de herramientas, y ese set siempre incluye al menos una fuente de fuego, así que siempre existe una solución.

<details>
<summary><b>🔥 Reglas exactas de las herramientas</b></summary>
<br>

| Herramienta   | Qué hace                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------- |
| **Spark**     | Prende fuego una celda inflamable y seca.                                                         |
| **Meteor**    | Destruye un área de 3x3 y una onda expansiva enciende el anillo que la rodea.                     |
| **Rain**      | Moja un área de 3x3. Las celdas mojadas no se pueden encender.                                    |
| **Bulldozer** | Demuele una línea de 3 celdas. Suma puntos y funciona como cortafuegos, pero no desencadena nada. |
| **Wind**      | Empuja el fuego en una dirección para que pueda saltar un camino de 1 celda.                      |

Las herramientas se aplican en un orden fijo (Rain, Bulldozer, Wind, Meteor, Spark), así que una Spark sobre una celda que mojó Rain se rechaza antes de que empiece la partida.

</details>

## La ciudad

<img src="docs/readme/city.webp" alt="Los siete elementos de la ciudad con lo que los enciende, su valor y qué pasa cuando se destruyen" width="100%">

Los árboles, las casas, las torres y los hospitales se queman. Los **tanques** explotan al ser destruidos (anillo de 8 celdas), los **depósitos** provocan una gran explosión de 5x5 y las **torres de agua** inundan a sus vecinas. Los caminos y los estanques detienen el fuego. La gracia está en las reacciones en cadena: una chispa, un tanque y media ciudad se va.

El puntaje es el valor de cada celda destruida más 50 si se cumple la misión. Las reglas completas están en [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

## Una ciudad nueva cada día

<img src="docs/readme/days.webp" alt="Los cinco días del catálogo: First Spark, Safe Tanks, Across the Road, Big Bang y River Run, cada uno con su mapa, misión y herramientas" width="100%">

- El catálogo tiene cinco días hechos a mano y validados por un solver, con dificultad creciente (`src/shared/days.ts`).
- El día se elige según la fecha UTC y recorre el catálogo en ciclo (`src/shared/daily.ts`). Cambia a las 00:00 UTC, a partir del 2026-12-09.
- Los moderadores tienen opciones de menú para crear un post de un día específico del catálogo y un post de demostración. El post de demostración está fijado a un día fijo del catálogo, no al "día de hoy", para que los jurados siempre encuentren un puzzle jugable entre el 9 y el 16 de diciembre.

<details>
<summary><b>⏰ Publicación diaria automática</b></summary>
<br>

La publicación automática está implementada y testeada: una tarea del scheduler de Devvit (cron `0 13 * * *`, fecha de inicio 2026-12-09) crea el post, y una protección en Redis asegura que se haga un solo post por fecha UTC.

Está desactivada para el concurso: no hay un bloque `scheduler` en `devvit.json`, así que no corre ningún cron. Los cinco días del catálogo se publicaron a mano para que los jurados puedan jugarlos todos a la vez. Para activarla, vuelve a agregar esto a `devvit.json`:

```json
"scheduler": {
  "tasks": {
    "daily-post": {
      "endpoint": "/internal/scheduler/daily-post",
      "cron": "0 13 * * *"
    }
  }
},
```

</details>

### Funciones de Reddit

| Función                           | Qué hace                                                                               |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| **Racha**                         | Días consecutivos con una misión aprobada, más tu mejor racha.                         |
| **Mapa de calor de la comunidad** | Dónde colocaron sus herramientas los demás jugadores, celda por celda, al jugar.       |
| **Estadísticas de la comunidad**  | Cuántos jugadores intentaron el día y cuántos completaron la misión.                   |
| **Tarjeta para compartir**        | Copia al portapapeles una tarjeta corta con el resultado para pegarla como comentario. |
| **Distribución de puntajes**      | Los puntajes se guardan por día en Redis para indicar a cuántos jugadores superaste.   |

## Bajo el capó

<img src="docs/readme/server.webp" alt="El jugador envía solo las colocaciones, el servidor las verifica, vuelve a ejecutar el mismo motor y guarda un resultado por jugador por día en Redis" width="100%">

La simulación en `src/shared/sim/` es la única fuente de verdad. El cliente la usa para la vista previa y la animación, y el servidor nunca confía en el cliente:

1. El cliente envía **solo las posiciones de las herramientas**, nada más.
2. El servidor las valida contra el set de herramientas del día y las reglas de colocación.
3. El servidor vuelve a ejecutar la misma simulación desde el mapa inicial del día y calcula por sí mismo el resultado y el puntaje.
4. Solo se guarda ese resultado del servidor. El servidor garantiza un intento puntuado por usuario por día, y un envío repetido devuelve el resultado guardado.

El motor es determinista (sin `Math.random`, sin `Date`, solo matemática entera), así que las mismas posiciones siempre dan el mismo resultado en ambos lados. Las soluciones previstas viven en las herramientas del solver y en `data/solutions`, y `npm run check-bundles` falla si alguna vez terminan en el bundle del cliente o del servidor.

| Área       | Herramientas                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------- |
| Plataforma | [Devvit Web](https://developers.reddit.com/) 0.15.6, la plataforma para desarrolladores de Reddit |
| Cliente    | React 19 y Vite, ejecutándose en un webview de Reddit                                             |
| Servidor   | Hono, con Redis para la persistencia                                                              |
| Pixel art  | Dibujado por código como sprites SVG y renderizado con `image-rendering: pixelated`               |
| Tests      | Vitest, con 847 tests                                                                             |
| Lenguaje   | TypeScript en todo el proyecto                                                                    |

## Cómo ejecutarlo

Requisitos: Node 24 o superior y una cuenta de desarrollador de Reddit.

```bash
npm install
npm run login      # inicia sesión en Reddit
npm run dev        # playtest en Reddit (requiere un subreddit de prueba)
```

Las llamadas al backend (Redis, API de Reddit) no funcionan en local, así que haz el playtest en Reddit con `npm run dev`.

<details>
<summary><b>Otros comandos</b></summary>
<br>

| Comando                 | Qué hace                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run build`         | Compila el cliente y el servidor.                                                                                                          |
| `npm run test:unit`     | Ejecuta todos los tests unitarios (reglas del motor, días, lógica del servidor).                                                           |
| `npm run test:types`    | Verifica los tipos de todos los proyectos (`tsc --build`).                                                                                 |
| `npm run lint`          | Ejecuta ESLint.                                                                                                                            |
| `npm run validate-days` | Resuelve cada puzzle diario por búsqueda exhaustiva y comprueba sus controles de calidad (unos 35 s). Usa `-- --day 003` para un solo día. |
| `npm run check-bundles` | Compila el juego y falla si las soluciones o el código del solver terminaron en algún bundle.                                              |
| `npm run deploy`        | Verifica los tipos, ejecuta el lint y sube una nueva versión de la app.                                                                    |

</details>

<details>
<summary><b>Menú de moderadores (pruebas)</b></summary>
<br>

Los moderadores del subreddit tienen estas opciones: crear el post de hoy, crear un post de un día determinado, crear el post de demostración, reiniciar mi puntaje, y borrar todos los datos y resultados de la comunidad. Las dos últimas existen solo para pruebas.

</details>

<details>
<summary><b>Estructura del código</b></summary>
<br>

```
src/
  shared/sim/   motor de juego puro y determinista
  shared/       catálogo de días, rotación diaria, lógica de rachas, tipos de la API
  client/       interfaz en React: tarjeta inicial y el juego expandido
  server/       API con Hono, acciones de menú, scheduler, almacenamiento en Redis
tools/          solver de días y validadores
data/solutions/ soluciones previstas (solo desarrollo, nunca van en el bundle)
docs/           diseño del juego e imágenes de este README
```

</details>

## Qué está verificado y qué no

**Verificado con controles automáticos**

- Las reglas de la simulación, los tipos de misión, el puntaje y el determinismo (tests unitarios en `src/shared`).
- Cada día del catálogo tiene solución y no se resuelve con colocaciones triviales (`validate-days`).
- La lógica del servidor con un almacenamiento en memoria: el intento único por día, los contadores del mapa de calor y las estadísticas, las rachas y el reinicio (tests unitarios en `src/server`).
- Las soluciones no se incluyen en los bundles (`check-bundles`).
- Los tipos y el lint están limpios.

**Comprobado a mano, sin automatizar**

- La interfaz en un navegador de escritorio y con anchos de teléfono en una vista previa del navegador.
- El comportamiento táctil (presionar, arrastrar para apuntar, soltar para colocar, tocar para levantar), probado por quien desarrolló el juego en un teléfono real dentro de la app de Reddit. No se probaron otros teléfonos ni otros clientes de Reddit.
- El botón de copiar la tarjeta para compartir: el portapapeles dentro del webview de Reddit solo se probó a mano y no en todos los dispositivos.

**No verificado**

- La tarea del scheduler nunca se ejecutó en un despliegue real. Su lógica está cubierta por tests unitarios, y la misma creación de posts solo se ejercitó con las opciones manuales del menú en el subreddit de prueba.
- El comportamiento de Redis con muchos jugadores simultáneos. Los contadores usan operaciones atómicas de Redis, pero no se hizo ninguna prueba de carga.
- La tarjeta para compartir pegada como comentario desde muchas cuentas y dispositivos distintos.

---

<p align="center">
  <b>CIUDAD NUEVA CADA DÍA.</b> Ninguna persona resultó herida en la creación de este juego, solo píxeles.
</p>

<p align="center">
  <sub>Creado por <a href="https://www.linkedin.com/in/paula-kozak/">Pau Kozak</a> con <a href="https://developers.reddit.com/">Devvit Web</a> para el hackatón "Game of the Day" de Reddit. Licencia: <a href="LICENSE">BSD-3-Clause</a>.</sub>
</p>
