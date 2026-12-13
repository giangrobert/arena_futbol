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
| Cámara chica (auto, siempre, apagada) | `V` | |
| Lluvia / sol | `L` | |
| Gráficos (auto, alta, media, baja, mínima) | `G` | |
| Pausa / sonido | `P` / `M` | Start |

## Rúbrica
- **Narrador**: `src/juego/narrador.js`. Pon tus audios con voz clonada en `audio/` y nómbralos en `NARRADOR` de `src/config.js`; sin audios narra la voz del navegador.
- **Música**: `music/`, con las pistas nombradas en `MUSICA` de `src/config.js`. «Match Night» suena en la entrada, los menús y la salida de los equipos; durante el juego no hay música, y el himno entra con el pitazo final. La música baja sola cuando habla el narrador. El menú y el estadio se mueven con ella: el juego mide los graves en vivo y, en cada golpe, laten el título y los balones, destellan los focos, saltan los carteles y cambia el estadio.
- **Vallas publicitarias** LED con los logos reales (Pragmatic, Holistec, G Perú, PJG System, Imports King, Anthony Baldoceda), recortados de `img/logos_sponsor.jpeg` (`LOGOS` y `PATROCINADORES` en `src/config.js`).
- **Cámaras**: TV, jugador, aérea, detrás del arco y penal, más ventana chica y tomas de cine.
- **Física**: gravedad, aire, efecto Magnus, botes, rodadura, postes, travesaño y red (`src/motor/fisica.js`).
- **Marcador y reloj** PJG System en pantalla y en la pantalla gigante del estadio.
- **Criterios sorpresa**: clima sol → lluvia; el penal de Baggio; el penal con anuncio de Pragmatic y Holistec, tifo de Anthony, PJG System anunciando el gol, panel Benchips con estadísticas y ¡Gol Benchips! grabado y compartible.

## Diseño
Entrada animada (el balón rueda y se queda como la «O» de COPA; al entrar hace zoom a cámara), transiciones entre pantallas con un telón diagonal y balones en tres profundidades (paralaje), y menú con capas que siguen al mouse. Todo en `src/juego/transiciones.js` y `css/efectos.css`; respeta `prefers-reduced-motion`.

## Sedes
Seis estadios con identidad propia (`ESTADIOS` en `src/config.js`): Arena JMD, La Caldera, Estadio del Puerto, Nido del Cóndor, Fortaleza Esmeralda y Coliseo de la Copa. Cambian la hora del día (día, atardecer, noche con reflectores y estrellas), el corte del césped, el color de las tribunas, el techo y los colores de la hinchada, que se viste del equipo local. Cada equipo tiene su casa; en la Copa los cuartos se juegan en casa del local, la semifinal en la Arena JMD y la final de noche en el Coliseo. También se puede fijar una sede en el menú.

Antes de cada partido hay una presentación de los equipos con su escudo, fortalezas y alineación.

## Tiros libres
Modo de cinco tiros libres por lado: el balón sale de un punto distinto cada vez (14 a 19 m) y dos rivales forman barrera tapando el primer palo. Se apunta y se carga igual que un penal; si el balón pega en la barrera, cuenta como fallo.

## Repetición
Tras cada gol y cada penal el juego muestra la jugada en cámara lenta desde detrás del arco (`src/juego/repeticion.js`). No vuelve a simular: guarda cuadro a cuadro la posición y la pose de los huesos de cada jugador y del balón, y las vuelve a poner en escena. Se salta con `Espacio`.

## Rendimiento
Pensado para que no se trabe en computadoras modestas:
- Cada jugador es **una sola malla con esqueleto** (2 llamadas de dibujo en vez de 33) y las piezas fijas del estadio y las vallas se funden en pocas mallas. De ~1.500 llamadas por cuadro a ~105 en calidad alta y 45 en baja.
- **Calidad adaptativa** (`src/motor/calidad.js`): mide los FPS y baja o sube sola entre Alta, Media, Baja y Mínima. Se puede fijar en el menú (Gráficos) o con la tecla `G`.
- En baja no hay mapa de sombras (sombra redonda bajo cada jugador), ni cámara chica, ni desenfoques en la interfaz, y la resolución interna baja.
- El 3D no se dibuja mientras la entrada lo tapa y va a medio ritmo detrás del menú.

## Estructura
```
src/motor/   entrada, física del balón, cámaras
src/mundo/   estadio, jugadores articulados, tifo, clima
src/juego/   partido + IA, penales, HUD, sonido, narrador, grabador, torneo
lib/three/   Three.js 0.170 (MIT)
```

Licencia MIT.
