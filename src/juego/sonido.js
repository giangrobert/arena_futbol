// sonido.js — Sonido hecho con código (Web Audio): silbato, patada, público, gol, lluvia y trueno.
// Los efectos no usan archivos; la música sí (config.js → MUSICA). El navegador recién deja sonar después del primer clic o tecla.
//
// También trae una «voz de respaldo» (speechSynthesis) para el narrador cuando todavía no hay
// audios con la voz clonada en config.js → NARRADOR.

import { MUSICA } from '../config.js';

export function crearSonido() {
  let ctx = null, maestro, publico, publicoGain, lluviaGain, rever, cantos, relojCantos, bajo;
  const s = { activo: true, voz: true, animada: false };   // animada: la hinchada canta y hace palmas (solo en partido)

  function ruido(seg = 2) {
    const b = ctx.createBuffer(1, ctx.sampleRate * seg, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function bucle(buffer, filtro, frec, q, gain) {
    const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = filtro; f.frequency.value = frec; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(maestro); src.start();
    return g;
  }

  s.despertar = () => {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    ctx.onstatechange = () => aplicarMusica();
    maestro = ctx.createGain(); maestro.gain.value = s.activo ? 0.8 : 0; maestro.connect(ctx.destination);
    const r = ruido(3);
    // Eco del estadio: una reverberación larga que comparten la tribuna, el silbato y el relato
    const largo = Math.floor(ctx.sampleRate * 2.6), imp = ctx.createBuffer(2, largo, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = imp.getChannelData(c); for (let i = 0; i < largo; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / largo, 2.6) * (i < 900 ? i / 900 : 1); }
    rever = ctx.createConvolver(); rever.buffer = imp;
    const rg = ctx.createGain(); rg.gain.value = 0.3; rever.connect(rg).connect(maestro);
    // Tribuna en capas: rugido grave, murmullo de voces y el siseo de miles de aplausos, que respiran solos
    publicoGain = ctx.createGain(); // «bajo» agacha la tribuna y los cánticos mientras habla el relator, para que la voz se entienda
    bajo = ctx.createGain(); bajo.connect(maestro); bajo.connect(rever);
    publicoGain.gain.value = 0.05; publicoGain.connect(bajo);
    for (const [tipo, frec, q, vol, lfo] of [['lowpass', 260, 0.5, 1.5, 0.07], ['bandpass', 520, 0.6, 1, 0.11], ['bandpass', 1050, 0.9, 0.55, 0.17], ['bandpass', 2600, 0.7, 0.22, 0.23]]) {
      const src = ctx.createBufferSource(); src.buffer = r; src.loop = true; src.playbackRate.value = 0.85 + Math.random() * 0.3;
      const f = ctx.createBiquadFilter(); f.type = tipo; f.frequency.value = frec; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = vol;
      const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = lfo; og.gain.value = vol * 0.35; o.connect(og).connect(g.gain); o.start();
      src.connect(f).connect(g).connect(publicoGain); src.start(Math.random());
    }
    cantos = ctx.createGain(); cantos.gain.value = 1; cantos.connect(bajo);
    clearInterval(relojCantos); relojCantos = setInterval(() => { if (ctx.state === 'running' && s.animada && Math.random() < 0.6) (Math.random() < 0.5 ? s.palmas : s.cantico)(); }, 9000);
    lluviaGain = bucle(r, 'highpass', 2400, 0.3, 0);          // lluvia
    publico = publicoGain;
    aplicarMusica();
  };

  // Música: una pista a la vez, con fundido entre una y otra. Baja sola mientras habla el narrador.
  const pistas = {};
  let quiero = null, deFondo = false, hablando = false;
  function aplicarMusica() {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (const c in pistas) {
      if (c === quiero) continue;
      const p = pistas[c];
      p.g.gain.setTargetAtTime(0, t, 0.4); clearTimeout(p.fin);
      p.fin = setTimeout(() => quiero !== c && p.el.pause(), 2200);
    }
    if (!quiero) return;
    let p = pistas[quiero];
    if (!p) {
      const el = new Audio(MUSICA[quiero].src); el.loop = true;
      const g = ctx.createGain(); g.gain.value = 0;
      const fuente = ctx.createMediaElementSource(el);
      fuente.connect(g).connect(maestro);
      if (!analizador) {
        analizador = ctx.createAnalyser(); analizador.fftSize = 1024; analizador.smoothingTimeConstant = 0.35;
        analizador.minDecibels = -75; analizador.maxDecibels = -12;
        espectro = new Uint8Array(analizador.frequencyBinCount);
      }
      fuente.connect(analizador);                        // se mide antes del volumen, así el ritmo no depende de él
      p = pistas[quiero] = { el, g };
    }
    clearTimeout(p.fin);
    if (p.el.paused) { if (MUSICA[quiero].reinicia) p.el.currentTime = 0; p.el.play().catch(() => {}); }
    const vol = (deFondo && MUSICA[quiero].fondo) || MUSICA[quiero].vol;
    p.g.gain.setTargetAtTime(vol * (hablando ? 0.35 : 1), t, hablando ? 0.15 : 0.6);
  }
  s.musica = (clave, fondo = false) => { quiero = MUSICA[clave] ? clave : null; deFondo = fondo; aplicarMusica(); };
  s.hablando = (si) => { hablando = si; aplicarMusica(); if (bajo) bajo.gain.setTargetAtTime(si ? 0.5 : 1, ctx.currentTime, si ? 0.12 : 0.5); };

  // Ritmo: mide los graves de la música en vivo para que el menú y el estadio se muevan con ella.
  // «pulso» salta a 1 en cada golpe y cae enseguida; «golpe» es verdadero solo en el cuadro del golpe.
  let analizador = null, espectro = null, media = 0, pulso = 0, desdeGolpe = 9;
  const ritmo = { pulso: 0, grave: 0, golpe: false, suena: false };
  s.ritmo = (dt) => {
    ritmo.golpe = false;
    pulso = Math.max(0, pulso - dt * 3.2);
    let g = 0;
    ritmo.suena = !!(analizador && s.activo && quiero && pistas[quiero] && !pistas[quiero].el.paused);
    if (ritmo.suena) {
      analizador.getByteFrequencyData(espectro);
      for (let i = 1; i <= 5; i++) g += espectro[i];     // de 45 a 230 Hz: bombo y bajo
      g /= 5 * 255;
      desdeGolpe += dt;
      if (g > media + 0.06 && g > 0.35 && desdeGolpe > 0.26) { ritmo.golpe = true; pulso = 1; desdeGolpe = 0; }
      media += (g - media) * Math.min(1, dt * 2.5);
    }
    ritmo.pulso = pulso; ritmo.grave += (g - ritmo.grave) * Math.min(1, dt * 10);
    return ritmo;
  };
  addEventListener('pointerdown', s.despertar);
  addEventListener('keydown', s.despertar);

  s.silenciar = () => { s.activo = !s.activo; if (maestro) maestro.gain.value = s.activo ? 0.8 : 0; if (!s.activo) speechSynthesis?.cancel(); return s.activo; };

  const tono = (frec, dur, tipo = 'sine', vol = 0.2, cuando = 0, glide = 0) => {
    if (!ctx) return;
    const t = ctx.currentTime + cuando;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tipo; o.frequency.setValueAtTime(frec, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(maestro); if (rever) g.connect(rever); o.start(t); o.stop(t + dur + 0.05);
    return o;
  };

  s.silbato = (largo = false) => {
    if (!ctx) return;
    const pitidos = largo ? [[0, 0.9]] : [[0, 0.22], [0.3, 0.5]];
    for (const [c, d] of pitidos) {
      const o = tono(2950, d, 'square', 0.05, c);
      if (o) { const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 38; lg.gain.value = 90; lfo.connect(lg).connect(o.frequency); lfo.start(ctx.currentTime + c); lfo.stop(ctx.currentTime + c + d); }
    }
  };
  s.patada = (fuerza = 0.5) => { tono(140, 0.12, 'sine', 0.25 + fuerza * 0.3, 0, 50); tono(900, 0.03, 'triangle', 0.05); };
  s.poste = () => { tono(880, 0.6, 'triangle', 0.15); tono(1320, 0.45, 'sine', 0.08); };
  s.ola = (vol = 0.35, seg = 2.5) => {            // rugido de la tribuna
    if (!publico) return;
    const t = ctx.currentTime, g = publico.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(vol, t + 0.25); g.linearRampToValueAtTime(0.05, t + seg);
  };
  // Salida para grabar: el mismo sonido que se oye, como pista de audio para el video del gol
  let salida = null;
  s.flujo = () => { if (!ctx) return null; if (!salida) { salida = ctx.createMediaStreamDestination(); maestro.connect(salida); } return salida.stream; };

  // Megafonía: el relato suena por los parlantes del estadio: comprimido, con presencia,
  // un eco que rebota en la tribuna de enfrente y la reverberación larga del estadio
  let sala = null;
  s.megafonia = (el) => {
    if (!ctx || ctx.state !== 'running') return false;
    try {
      if (!sala) {
        const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -22; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
        const brillo = ctx.createBiquadFilter(); brillo.type = 'peaking'; brillo.frequency.value = 3000; brillo.Q.value = 0.8; brillo.gain.value = 4;
        const seco = ctx.createGain(); seco.gain.value = 1.5;
        const eco = ctx.createDelay(1); eco.delayTime.value = 0.27;
        const vuelve = ctx.createGain(); vuelve.gain.value = 0.34;
        const opaco = ctx.createBiquadFilter(); opaco.type = 'lowpass'; opaco.frequency.value = 2400;
        const ecoVol = ctx.createGain(); ecoVol.gain.value = 0.3;
        const aSala = ctx.createGain(); aSala.gain.value = 0.9;
        comp.connect(brillo); brillo.connect(seco).connect(maestro);
        brillo.connect(eco); eco.connect(opaco).connect(vuelve).connect(eco); opaco.connect(ecoVol).connect(maestro);
        brillo.connect(aSala).connect(rever);
        sala = comp;
      }
      ctx.createMediaElementSource(el).connect(sala);
      return true;
    } catch { return false; }
  };
  // Hinchada: palmas con bombo (pa, pa, pa-pa-pa) y un cántico coreado por la tribuna
  s.palmas = () => {
    if (!ctx) return;
    const t0 = ctx.currentTime + 0.1, rz = ruido(0.2);
    for (let v = 0; v < 3; v++) for (const dt of [0, 0.5, 1, 1.25, 1.5]) {
      const t = t0 + v * 2 + dt;
      const src = ctx.createBufferSource(); src.buffer = rz;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.9;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.11, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      src.connect(f).connect(g).connect(cantos); src.start(t); src.stop(t + 0.2);
      const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.16);
      og.gain.setValueAtTime(0.16, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(og).connect(cantos); o.start(t); o.stop(t + 0.25);
    }
  };
  s.cantico = () => {
    if (!ctx) return;
    const t0 = ctx.currentTime + 0.1, base = [196, 220, 175][(Math.random() * 3) | 0];
    const notas = [[1, 0.5], [1, 0.5], [1.19, 0.5], [1, 0.25], [0.89, 0.25], [1, 0.9], [1.19, 0.5], [1.33, 0.5], [1.19, 0.5], [1, 1.1]];
    const boca = ctx.createBiquadFilter(); boca.type = 'bandpass'; boca.frequency.value = 640; boca.Q.value = 1.6;
    const g = ctx.createGain(); g.gain.value = 0.05; boca.connect(g).connect(cantos);
    let t = t0;
    for (const [n, d] of notas) {
      for (const des of [-14, -5, 0, 6, 13]) {       // muchas voces un poco desafinadas
        const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = base * n; o.detune.value = des + (Math.random() - 0.5) * 8;
        og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(0.5, t + 0.07); og.gain.setValueAtTime(0.5, t + d * 0.7); og.gain.linearRampToValueAtTime(0.0001, t + d);
        o.connect(og).connect(boca); o.start(t); o.stop(t + d + 0.02);
      }
      t += d;
    }
  };
  // Gol: la tribuna ruge más fuerte y por más tiempo
  s.gol = () => { s.ola(0.75, 5.5); tono(220, 1.2, 'sawtooth', 0.05, 0.1); tono(330, 1.2, 'sawtooth', 0.04, 0.1); };
  s.uy = () => s.ola(0.28, 1.6);
  s.lluvia = (n) => { if (lluviaGain) lluviaGain.gain.value = n * 0.12; };
  s.trueno = () => {
    if (!ctx) return;
    const src = ctx.createBufferSource(); src.buffer = ruido(3);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180;
    const g = ctx.createGain(), t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
    src.connect(f).connect(g).connect(maestro); src.start(); src.stop(t + 3);
  };

  // Voz de respaldo del narrador
  let vozEs = null;
  const elegirVoz = () => { const v = speechSynthesis.getVoices(); vozEs = v.find((x) => /es[-_](PE|MX|US|419)/i.test(x.lang)) || v.find((x) => /^es/i.test(x.lang)) || null; };
  if ('speechSynthesis' in window) { elegirVoz(); speechSynthesis.onvoiceschanged = elegirVoz; }
  s.decir = (texto, urgente = false) => {
    if (!s.activo || !s.voz || !('speechSynthesis' in window)) return;
    if (urgente) speechSynthesis.cancel(); else if (speechSynthesis.speaking) return;
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = vozEs?.lang || 'es-ES'; if (vozEs) u.voice = vozEs;
    u.rate = 1.08; u.pitch = 1.05;
    u.onstart = () => s.hablando(true); u.onend = u.onerror = () => s.hablando(false);
    speechSynthesis.speak(u);
  };
  return s;
}
