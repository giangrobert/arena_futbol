// sonido.js — Sonido hecho con código (Web Audio): silbato, patada, público, gol, lluvia y trueno.
// No usa archivos. El navegador recién deja sonar después del primer clic o tecla.
//
// También trae una «voz de respaldo» (speechSynthesis) para el narrador cuando todavía no hay
// audios con la voz clonada en config.js → NARRADOR.

export function crearSonido() {
  let ctx = null, maestro, publico, publicoGain, lluviaGain;
  const s = { activo: true, voz: true };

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
    maestro = ctx.createGain(); maestro.gain.value = s.activo ? 0.8 : 0; maestro.connect(ctx.destination);
    const r = ruido(3);
    publicoGain = bucle(r, 'bandpass', 520, 0.6, 0.05);      // murmullo de la tribuna
    lluviaGain = bucle(r, 'highpass', 2400, 0.3, 0);          // lluvia
    publico = publicoGain;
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
    o.connect(g).connect(maestro); o.start(t); o.stop(t + dur + 0.05);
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
  s.gol = () => { s.ola(0.5, 4.5); tono(220, 1.2, 'sawtooth', 0.05, 0.1); tono(330, 1.2, 'sawtooth', 0.04, 0.1); };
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
    speechSynthesis.speak(u);
  };
  return s;
}
