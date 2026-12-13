// narrador.js — Narra los eventos del partido.
// Prioridad: tus audios con voz clonada (config.js → NARRADOR). Si una lista está vacía,
// habla la voz del navegador con el texto de respaldo, para que nunca quede mudo.

import { NARRADOR } from '../config.js';

export function crearNarrador(sonido) {
  let audio = null, ultimo = 0;
  const elegir = (l) => l[(Math.random() * l.length) | 0];
  return {
    decir(clave, texto, urgente = false) {
      const lista = NARRADOR[clave];
      const ahora = performance.now();
      if (!urgente && ahora - ultimo < 2200) return;
      ultimo = ahora;
      if (lista && lista.length) {
        if (!sonido.activo) return;
        if (audio) audio.pause();
        audio = new Audio(elegir(lista));
        // Si el archivo todavía no existe, narra la voz de respaldo
        const respaldo = () => texto && sonido.decir(Array.isArray(texto) ? elegir(texto) : texto, urgente);
        audio.onerror = respaldo;
        audio.play().catch((e) => { if (e.name !== 'NotAllowedError') respaldo(); });
        return;
      }
      if (texto) sonido.decir(Array.isArray(texto) ? elegir(texto) : texto, urgente);
    },
  };
}
