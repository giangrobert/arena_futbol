# Copa Arena · fútbol 5 en 3D

Videojuego de fútbol en el navegador hecho con **Three.js** para el **Hackathon Ready Set Go! de JMD Learning**.
Motor, física, IA, cámaras, jugadores y estadio escritos desde cero. Three.js solo dibuja.

## Jugar

```bash
node servidor.mjs        # http://localhost:8080
```

## Modos
- **Copa Arena**: torneo de 8 equipos (cuartos, semis, final). Si hay empate, penales.
- **Amistoso**: partido rápido contra el rival que elijas.
- **Tanda de penales**: 5 por lado y muerte súbita. Pateas y atajas.
- **El penal de Baggio (1994)**: la final de Pasadena. Mira cómo fue o patea tú para cambiar la historia.

## Controles
| Acción | Teclado | Mando |
|---|---|---|
| Mover | `WASD` / flechas | stick |
| Correr | `Shift` | RB |
| Pase / quitar | `Espacio` o `J` | A |
| Tiro (mantener y soltar) | `K` | X / B |
| Cambiar jugador | `Q` | LB |
| Cámaras | `C`, `1`–`5` | Y |
| Lluvia / sol | `L` | |
| Pausa / sonido | `P` / `M` | Start |

## Rúbrica
- **Narrador**: `src/juego/narrador.js`. Pon tus audios con voz clonada en `audio/` y nómbralos en `NARRADOR` de `src/config.js`; sin audios narra la voz del navegador.
- **Vallas publicitarias** LED con los logos reales (Pragmatic, Holistec, G Perú, PJG System, Imports King, Anthony Baldoceda), recortados de `img/logos_sponsor.jpeg` (`LOGOS` y `PATROCINADORES` en `src/config.js`).
- **Cámaras**: TV, jugador, aérea, detrás del arco y penal, más ventana chica y tomas de cine.
- **Física**: gravedad, aire, efecto Magnus, botes, rodadura, postes, travesaño y red (`src/motor/fisica.js`).
- **Marcador y reloj** PJG System en pantalla y en la pantalla gigante del estadio.
- **Criterios sorpresa**: clima sol → lluvia; el penal de Baggio; el penal con anuncio de Pragmatic y Holistec, tifo de Anthony, PJG System anunciando el gol, panel Benchips con estadísticas y ¡Gol Benchips! grabado y compartible.

## Diseño
Entrada animada (el balón rueda y se queda como la «O» de COPA; al entrar hace zoom a cámara), transiciones entre pantallas con un telón diagonal y balones en tres profundidades (paralaje), y menú con capas que siguen al mouse. Todo en `src/juego/transiciones.js` y `css/efectos.css`; respeta `prefers-reduced-motion`.

## Estructura
```
src/motor/   entrada, física del balón, cámaras
src/mundo/   estadio, jugadores articulados, tifo, clima
src/juego/   partido + IA, penales, HUD, sonido, narrador, grabador, torneo
lib/three/   Three.js 0.170 (MIT)
```

Licencia MIT.
