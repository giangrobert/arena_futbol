// narrador.js — Narra los eventos del partido.
// Prioridad: tus audios con voz clonada (config.js → NARRADOR). Si una lista está vacía,
// habla la voz del navegador con el texto de respaldo, para que nunca quede mudo.

import { NARRADOR } from '../config.js';

export function crearNarrador(sonido) {
  let audio = null, ultimo = 0, cola = null, anterior = '';
  const GRANDES = ['gol', 'golpenal', 'final', 'campeon', 'penal', 'baggio', 'bienvenida'];   // estos sí interrumpen
  const elegir = (l) => l[(Math.random() * l.length) | 0];
  return {
    // Relato de fondo: comenta la jugada solo si el relator está callado (nunca pisa un gol ni otra frase)
    comentar(clave, texto, pausa = 6500) {
      if (performance.now() - ultimo < pausa || (audio && !audio.ended && !audio.paused) || speechSynthesis?.speaking) return false;
      this.decir(clave, texto, false); return true;
    },
    decir(clave, texto, urgente = false) {
      const lista = NARRADOR[clave];
      const ahora = performance.now();
      if (!urgente && ahora - ultimo < 2200) return;
      // Ninguna frase se corta a la mitad: solo los momentos grandes interrumpen. Lo demás espera su turno
      // (lo urgente) o se calla (lo de relleno).
      const sonando = audio && !audio.ended && !audio.paused;
      if (sonando && !GRANDES.includes(clave)) {
        if (urgente) cola = { clave, texto, hasta: ahora + 5000 };
        return;
      }
      cola = null;
      ultimo = ahora;
      if (lista && lista.length) {
        if (!sonido.activo) return;
        if (audio && sonando) { const v = audio; let n = 0; const baja = setInterval(() => { v.volume = Math.max(0, 1 - ++n / 6); if (n >= 6) { clearInterval(baja); v.pause(); } }, 25); }   // fundido corto: sin chasquido al cortar
        else if (audio) audio.pause();
        let ruta = elegir(lista); if (ruta === anterior && lista.length > 1) ruta = lista[(lista.indexOf(ruta) + 1) % lista.length];   // no repite la misma seguida
        anterior = ruta; speechSynthesis?.cancel();          // la voz de respaldo nunca se monta sobre la clonada
        const a = audio = new Audio(ruta);
        a.onplay = () => sonido.hablando?.(true);                 // la música baja mientras narra
        a.onpause = () => { if (audio === a && !a.ended) sonido.hablando?.(false); };
        a.onended = () => {
          if (audio === a) sonido.hablando?.(false);
          const c = cola; cola = null;
          if (c && performance.now() < c.hasta) this.decir(c.clave, c.texto, true);   // lo que esperaba su turno
        };
        sonido.megafonia?.(audio);                       // suena por los parlantes del estadio
        // Si el archivo todavía no existe, narra la voz de respaldo
        const respaldo = () => texto && audio === a && sonido.decir(Array.isArray(texto) ? elegir(texto) : texto, urgente);
        audio.onerror = respaldo;
        audio.play().catch((e) => { if (e.name !== 'NotAllowedError') respaldo(); });
        return;
      }
      if (texto) sonido.decir(Array.isArray(texto) ? elegir(texto) : texto, urgente);
    },
  };
}
