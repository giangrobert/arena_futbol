// config.js — Todo lo que se puede ajustar sin tocar el motor.
// Medidas en metros, tiempos en segundos, velocidades en m/s.

// Cancha de fútbol 5 «Arena». El eje X va de arco a arco; el eje Z, de banda a banda.
export const CAMPO = { largo: 56, ancho: 34 };
export const ARCO = { ancho: 5, alto: 2.1, fondo: 1.5, poste: 0.06 };
export const AREA = { largo: 8, ancho: 16 };
export const PUNTO_PENAL = 9;          // metros desde la línea de gol

export const BALON = {
  radio: 0.11,
  arrastre: 0.013,   // resistencia del aire (crece con v²)
  magnus: 0.006,     // efecto: la curva por el giro
  rebote: 0.58,      // energía que conserva al botar
  rodadura: 0.8,     // frenado del césped al rodar, m/s²
};

export const JUGADOR = { velocidad: 6.4, sprint: 8.4, aceleracion: 16, giro: 12, alcance: 0.7 };

// Formación 1-2-1-1 (fútbol 5). x: 0 arco propio → 1 arco rival. z: 0..1 de banda a banda.
export const FORMACION = [
  { rol: 'ARQ', x: 0.03, z: 0.5, numero: 1 },
  { rol: 'DEF', x: 0.24, z: 0.3, numero: 4 },
  { rol: 'DEF', x: 0.24, z: 0.7, numero: 3 },
  { rol: 'MED', x: 0.45, z: 0.5, numero: 8 },
  { rol: 'DEL', x: 0.64, z: 0.5, numero: 10 },
];

// Equipos originales de la Copa Arena. ata/def/vel/arq de 60 a 95.
export const EQUIPOS = [
  { id: 'con', diseno: 'banda', nombre: 'Cóndores', corto: 'CON', camiseta: '#1b3f8f', detalle: '#f2c14e', short: '#0f234f', medias: '#1b3f8f', piel: 0, ata: 84, def: 80, vel: 78, arq: 82 },
  { id: 'jag', diseno: 'rayas', nombre: 'Jaguares', corto: 'JAG', camiseta: '#f2b705', detalle: '#1a1a1a', short: '#1a1a1a', medias: '#f2b705', piel: 1, ata: 88, def: 72, vel: 86, arq: 74 },
  { id: 'tib', diseno: 'mangas', nombre: 'Tiburones', corto: 'TIB', camiseta: '#36a9e1', detalle: '#ffffff', short: '#ffffff', medias: '#36a9e1', piel: 2, ata: 76, def: 84, vel: 80, arq: 86 },
  { id: 'vol', diseno: 'mitades', nombre: 'Volcanes', corto: 'VOL', camiseta: '#c8262c', detalle: '#111111', short: '#111111', medias: '#c8262c', piel: 3, ata: 86, def: 76, vel: 82, arq: 76 },
  { id: 'hal', diseno: 'banda', nombre: 'Halcones', corto: 'HAL', camiseta: '#f4f4f0', detalle: '#c8262c', short: '#c8262c', medias: '#f4f4f0', piel: 0, ata: 78, def: 82, vel: 84, arq: 80 },
  { id: 'pum', diseno: 'rayas', nombre: 'Pumas', corto: 'PUM', camiseta: '#6a3fa0', detalle: '#f2c14e', short: '#2b1747', medias: '#6a3fa0', piel: 1, ata: 80, def: 78, vel: 76, arq: 84 },
  { id: 'tor', diseno: 'mangas', nombre: 'Tormenta', corto: 'TOR', camiseta: '#2f3640', detalle: '#c6f24e', short: '#2f3640', medias: '#c6f24e', piel: 2, ata: 82, def: 86, vel: 74, arq: 78 },
  { id: 'esm', diseno: 'rayas', nombre: 'Esmeralda', corto: 'ESM', camiseta: '#17874a', detalle: '#ffffff', short: '#ffffff', medias: '#17874a', piel: 3, ata: 74, def: 80, vel: 88, arq: 82 },
];

// Uniformes del homenaje «El penal de Baggio» (Pasadena, 1994).
export const BAGGIO = {
  azul: { id: 'ita', nombre: 'Italia', corto: 'ITA', camiseta: '#1f4fa8', detalle: '#ffffff', short: '#ffffff', medias: '#1f4fa8', piel: 0, ata: 90, def: 90, vel: 80, arq: 88 },
  amarillo: { id: 'bra', diseno: 'mangas', nombre: 'Brasil', corto: 'BRA', camiseta: '#f6d32d', detalle: '#1d8a43', short: '#1d4fa0', medias: '#ffffff', piel: 2, ata: 90, def: 86, vel: 84, arq: 88 },
};

// Logos de los patrocinadores: un archivo por marca.
export const LOGOS = {
  pragmatic: 'img/pragmatic.png', holistec: 'img/holistec.png', gperu: 'img/gperu.png',
  pjg: 'img/pjg.png', imports: 'img/imports.png', anthony: 'img/anthony.png', anthonyCara: 'img/anthony-cara.png',
};

// Vallas LED: una marca por valla. logo = clave de LOGOS; al = texto grande junto a un logo cuadrado;
// sin logo se escribe «texto». fondo y acento definen el panel.
export const PATROCINADORES = [
  { texto: 'PRAGMATIC', logo: 'pragmatic', fondo: '#ffffff', acento: '#8b1e63', tinta: '#111111' },
  { texto: 'HOLISTEC', logo: 'holistec', al: 'HOLISTEC', fondo: '#010136', acento: '#39b54a', tinta: '#ffffff' },
  { texto: 'PJG SYSTEM', logo: 'pjg', fondo: '#ffffff', acento: '#2d6fd2', tinta: '#16245c' },
  { texto: 'G PERÚ', logo: 'gperu', fondo: '#0e121d', acento: '#c9a15c', tinta: '#ffffff' },
  { texto: 'BENCHIPS', fondo: '#ffb703', acento: '#1d1d1d', tinta: '#1d1d1d' },
  { texto: 'IMPORTS KING', logo: 'imports', al: 'IMPORTS KING', fondo: '#ffffff', acento: '#111111', tinta: '#111111' },
  { texto: 'ANTHONY BALDOCEDA', logo: 'anthony', fondo: '#ffffff', acento: '#111111', tinta: '#111111' },
  { texto: 'JMD LEARNING', fondo: '#1e3a8a', acento: '#f2c14e', tinta: '#ffffff' },
];

// Tifo gigante en la tribuna detrás del arco de los penales: la cara sale de la hoja de logos.
export const TIFO = { texto: 'ANTHONY', lema: 'BALDOCEDA · EL JURADO DE LA ARENA', logo: 'anthonyCara' };

// Narrador con tu voz clonada: pon tus audios en audio/ y nómbralos aquí.
// Si una lista está vacía, narra la voz del navegador con el texto de respaldo.
export const NARRADOR = {
  bienvenida: ['audio/bienvenida.mp3'],
  inicio: ['audio/inicio.mp3'],
  gol: ['audio/gol-1.mp3', 'audio/gol-2.mp3', 'audio/gol-3.mp3', 'audio/gol-4.mp3'],
  golpenal: ['audio/golbenchips.mp3'],
  // Relato continuo de la jugada
  pase: ['audio/pase-1.mp3', 'audio/pase-2.mp3'],
  robo: ['audio/robo-1.mp3'],
  ataque: ['audio/ataque-1.mp3', 'audio/ataque-2.mp3'],
  ambiente: ['audio/ambiente-1.mp3'],
  corner: ['audio/corner.mp3'],
  banda: ['audio/banda.mp3'],
  finta: ['audio/finta.mp3'],
  falta: ['audio/falta.mp3'],
  amarilla: ['audio/amarilla.mp3'],
  acrobacia: ['audio/acrobacia.mp3'],
  centro: ['audio/centro.mp3'],
  tiro: ['audio/tiro.mp3'],
  atajada: ['audio/atajada.mp3'],
  poste: ['audio/poste.mp3'],
  final: ['audio/final.mp3'],
  penal: ['audio/penal.mp3'],
  lluvia: ['audio/lluvia.mp3'],
  baggio: ['audio/baggio.mp3'],
  campeon: ['audio/campeon.mp3'],
};

// Música (archivos en music/). «vol» es el volumen de la pista y «reinicia» la hace empezar de cero cada vez.
// Mientras se juega no hay música: solo el público y el narrador.
export const MUSICA = {
  inicio: { src: 'music/Match%20Night.mp3', vol: 0.45 },                      // entrada, menús y salida de los equipos
  final: { src: 'music/Himno%20Ceremonial.mp3', vol: 0.5, reinicia: true },    // pitazo final, resultado y campeón
};

// Sedes de la Copa Arena. Cada una tiene su hora del día, su corte de césped, el color de sus
// tribunas y si tiene techo. «casa» dice qué equipos juegan ahí de local.
export const ESTADIOS = {
  arena: { balon: ['#f7f7f2', '#c8262c', '#1b1f2a'], nombre: 'Arena JMD', ciudad: 'Lima', ambiente: 'dia', cesped: 'franjas', tono: '#3d7a33', techo: true, hormigon: '#69727c', casa: [] },
  caldera: { balon: ['#fff3d6', '#e2571e', '#7a1f12'], nombre: 'La Caldera', ciudad: 'Arequipa', ambiente: 'tarde', cesped: 'bandas', tono: '#467a2e', techo: false, hormigon: '#8a5f4c', casa: ['vol', 'jag'] },
  puerto: { balon: ['#f4fbff', '#1f8fd6', '#0b2e5c'], nombre: 'Estadio del Puerto', ciudad: 'Callao', ambiente: 'dia', cesped: 'damero', tono: '#3a7d3a', techo: false, hormigon: '#8fa3b5', casa: ['tib', 'tor'] },
  nido: { balon: ['#f7f7f2', '#f2b705', '#1b3f8f'], nombre: 'Nido del Cóndor', ciudad: 'Cusco', ambiente: 'tarde', cesped: 'aros', tono: '#3f7f38', techo: true, hormigon: '#5b6470', casa: ['con', 'hal'] },
  fortaleza: { balon: ['#f2fff4', '#17a34a', '#0d3b22'], nombre: 'Fortaleza Esmeralda', ciudad: 'Iquitos', ambiente: 'noche', cesped: 'diagonal', tono: '#2f7436', techo: true, hormigon: '#3f5247', casa: ['esm', 'pum'] },
  coliseo: { balon: ['#fff8dc', '#d4a017', '#15181d'], nombre: 'Coliseo de la Copa', ciudad: 'Lima', ambiente: 'noche', cesped: 'anchas', tono: '#357a35', techo: true, hormigon: '#2b3240', casa: [] },
};
export const casaDe = (id) => Object.keys(ESTADIOS).find((k) => ESTADIOS[k].casa.includes(id)) || 'arena';
