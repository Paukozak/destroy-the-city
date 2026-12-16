# Destroy the City

<p align="center">
  <a href="README.md"><img src="https://img.shields.io/badge/ENGLISH-0E0E12?style=for-the-badge" alt="English"></a>
  <a href="README.es.md"><img src="https://img.shields.io/badge/ESPA%C3%91OL-E84A7F?style=for-the-badge" alt="Español"></a>
</p>

**Una ciudad de píxeles nueva cada día. Tres herramientas. Una sola oportunidad para planear la reacción en cadena perfecta.**

Destroy the City es un juego de puzzles diario que vive dentro de un post de Reddit. Cada día recibes
una ciudad de píxeles de 12x12 y una misión. Colocas tres herramientas, presionas GO y ves cómo se
propaga el fuego, explotan los tanques y se inundan las torres de agua. Cumple el objetivo de la
misión y luego compara tu plan con el resto de la comunidad.

Hecho con [Devvit Web](https://developers.reddit.com/) para el hackatón "Game of the Day" de
Reddit. La ciudad tiene solo edificios e infraestructura: no hay personas ni víctimas, y el tono es
juguetón y retro, al estilo de los 90.

## Pruébalo

Subreddit: [r/destroy_the_city_dev](https://www.reddit.com/r/destroy_the_city_dev/)

Post de demostración (Día 003, juégalo aquí): https://www.reddit.com/r/destroy_the_city_dev/comments/1yfgk5h/destroy_the_city_day_003_across_the_road/

## Cómo se juega

1. Abre el post del día y lee la misión debajo del número de día (por ejemplo, "destroy every
   tank while the hospitals survive", es decir, destruye todos los tanques sin que caigan los
   hospitales).
2. Elige una de tus 3 herramientas y luego presiona el tablero. Una vista previa de la superficie
   muestra dónde caerá. Arrastra para ajustar, suelta sobre el tablero para colocarla o suelta
   fuera para cancelar. Toca una herramienta ya colocada para levantarla y moverla.
3. Presiona GO. La reacción en cadena se desarrolla tick a tick.
4. Obtienes un puntaje y un resultado de aprobado o desaprobado para la misión. Después ves el
   mapa de calor de la comunidad, tu racha y una tarjeta para compartir.

Solo se puntúa tu **primer** intento del día. Después puedes seguir experimentando con TRY AGAIN,
pero esas partidas son solo por diversión y nunca modifican tu puntaje.

### Las herramientas

| Herramienta   | Qué hace                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------- |
| **Spark**     | Prende fuego una celda inflamable y seca.                                                         |
| **Meteor**    | Destruye un área de 3x3 y una onda expansiva enciende el anillo que la rodea.                     |
| **Rain**      | Moja un área de 3x3. Las celdas mojadas no se pueden encender.                                    |
| **Bulldozer** | Demuele una línea de 3 celdas. Suma puntos y funciona como cortafuegos, pero no desencadena nada. |
| **Wind**      | Empuja el fuego en una dirección para que pueda saltar un camino de 1 celda.                      |

Cada día define un set fijo de 3 usos de herramientas, y ese set siempre incluye al menos una
fuente de fuego, así que siempre existe una solución.

### La ciudad

Los árboles, las casas, las torres y los hospitales se queman. Los **tanques** explotan al ser
destruidos (anillo de 8 celdas), los **depósitos** provocan una gran explosión de 5x5 y las
**torres de agua** inundan a sus vecinas. Los caminos y los estanques detienen el fuego. La gracia
está en las reacciones en cadena: una chispa, un tanque y media ciudad se va.

El puntaje es el valor de cada celda destruida más 50 si se cumple la misión. Las reglas completas
están en [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

## El sistema diario

- El catálogo tiene cinco días hechos a mano y validados por un solver, con dificultad creciente
  (`src/shared/days.ts`).
- El día se elige según la fecha UTC y recorre el catálogo en ciclo (`src/shared/daily.ts`).
  Cambia a las 00:00 UTC, a partir del 2026-12-09.
- La publicación diaria automática está implementada y testeada: una tarea del scheduler de Devvit
  (cron `0 13 * * *`, fecha de inicio 2026-12-09) crea el post, y una protección en Redis asegura
  que se haga un solo post por fecha UTC. Está desactivada para el concurso: no hay un bloque
  `scheduler` en `devvit.json`, así que no corre ningún cron. Los cinco días del catálogo se
  publicaron a mano para que los jurados puedan jugarlos todos a la vez.
- Para activarla, vuelve a agregar esto a `devvit.json`:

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

- Los moderadores también tienen opciones de menú para crear un post de un día específico del
  catálogo y un post de demostración. El post de demostración está fijado a un día fijo del
  catálogo, no al "día de hoy", para que los jurados siempre encuentren un puzzle jugable entre el 9
  y el 16 de diciembre.

## Funciones de Reddit

- **Racha:** días consecutivos con un intento puntuado, más tu mejor racha.
- **Mapa de calor de la comunidad:** después de jugar, ves dónde colocaron sus herramientas los
  demás jugadores, celda por celda.
- **Estadísticas de la comunidad:** cuántos jugadores intentaron el día y cuántos completaron la
  misión.
- **Tarjeta para compartir:** copia al portapapeles una tarjeta corta con el resultado para que el
  jugador pueda pegarla como comentario.
- **Distribución de puntajes:** los puntajes se guardan por día en Redis (no hay una tabla de
  posiciones pública en la interfaz).

## Stack tecnológico

- [Devvit Web](https://developers.reddit.com/) 0.15.6 (la plataforma para desarrolladores de Reddit)
- React 19 y Vite para el cliente (el juego corre en un webview de Reddit)
- Hono para el servidor, con Redis para la persistencia
- TypeScript en todo el proyecto y Vitest para los tests
- Pixel art dibujado por código y renderizado con `image-rendering: pixelated`

## Arquitectura: el servidor vuelve a simular cada envío

```
src/shared/sim/   Motor de juego puro y determinista (sin Math.random, sin Date, matemática entera)
src/shared/       Catálogo de días, rotación diaria, lógica de rachas, tipos de la API
src/client/       Interfaz en React: tarjeta inicial y el juego expandido
src/server/       API con Hono, acciones de menú, scheduler, almacenamiento en Redis
tools/            Solver de días y validadores
```

La simulación en `src/shared/sim/` es la única fuente de verdad. El cliente la usa para la vista
previa y la animación. El servidor nunca confía en el cliente:

1. El cliente envía **solo las posiciones de las herramientas**, nada más.
2. El servidor las valida contra el set de herramientas del día y las reglas de colocación.
3. El servidor vuelve a ejecutar la misma simulación desde el mapa inicial del día y calcula por sí
   mismo el resultado y el puntaje.
4. Solo se guarda ese resultado del servidor. El servidor garantiza un intento puntuado por
   usuario por día, y un envío repetido devuelve el resultado guardado.

Como el motor es determinista, las mismas posiciones siempre dan el mismo resultado en ambos
lados. Las soluciones previstas viven en las herramientas del solver y en `data/solutions`, y
`npm run check-bundles` falla si alguna vez terminan en el bundle del cliente o del servidor.

## Cómo ejecutarlo

Requisitos: Node 24 o superior y una cuenta de desarrollador de Reddit.

```
npm install
npm run login      # inicia sesión en Reddit
npm run dev        # playtest en Reddit (requiere un subreddit de prueba)
```

Las llamadas al backend (Redis, API de Reddit) no funcionan en local, así que haz el playtest en
Reddit con `npm run dev`.

| Comando                 | Qué hace                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run build`         | Compila el cliente y el servidor.                                                                                                          |
| `npm run test:unit`     | Ejecuta todos los tests unitarios (reglas del motor, días, lógica del servidor).                                                           |
| `npm run test:types`    | Verifica los tipos de todos los proyectos (`tsc --build`).                                                                                 |
| `npm run lint`          | Ejecuta ESLint.                                                                                                                            |
| `npm run validate-days` | Resuelve cada puzzle diario por búsqueda exhaustiva y comprueba sus controles de calidad (unos 35 s). Usa `-- --day 003` para un solo día. |
| `npm run check-bundles` | Compila el juego y falla si las soluciones o el código del solver terminaron en algún bundle.                                              |
| `npm run deploy`        | Verifica los tipos, ejecuta el lint y sube una nueva versión de la app.                                                                    |

### Menú de moderadores (pruebas)

Los moderadores del subreddit tienen estas opciones: crear el post de hoy, crear un post de un día
determinado, crear el post de demostración, reiniciar mi puntaje, y borrar todos los datos y
resultados de la comunidad. Las dos últimas existen solo para pruebas.

## Qué está verificado y qué no

**Verificado con controles automáticos**

- Las reglas de la simulación, los tipos de misión, el puntaje y el determinismo (tests unitarios en
  `src/shared`).
- Cada día del catálogo tiene solución y no se resuelve con colocaciones triviales
  (`validate-days`).
- La lógica del servidor con un almacenamiento en memoria: el intento único por día, los
  contadores del mapa de calor y las estadísticas, las rachas y el reinicio (tests unitarios en
  `src/server`).
- Las soluciones no se incluyen en los bundles (`check-bundles`).
- Los tipos y el lint están limpios.

**Comprobado a mano, sin automatizar**

- La interfaz en un navegador de escritorio y con anchos de teléfono en una vista previa del
  navegador.
- El comportamiento táctil (presionar, arrastrar para apuntar, soltar para colocar, tocar para
  levantar), probado por quien desarrolló el juego en un teléfono real dentro de la app de Reddit. No se
  probaron otros teléfonos ni otros clientes de Reddit.
- El botón de copiar la tarjeta para compartir: el portapapeles dentro del webview de Reddit solo se
  probó a mano y no en todos los dispositivos.

**No verificado**

- La tarea del scheduler nunca se ejecutó en un despliegue real. Su lógica está cubierta por tests
  unitarios, y la misma creación de posts solo se ejercitó con las opciones manuales del menú en el
  subreddit de prueba.
- El comportamiento de Redis con muchos jugadores simultáneos. Los contadores usan operaciones
  atómicas de Redis, pero no se hizo ninguna prueba de carga.
- La tarjeta para compartir pegada como comentario desde muchas cuentas y dispositivos distintos.

## Licencia

Consulta [LICENSE](LICENSE).
