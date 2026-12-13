"""generar.py — Narrador con tu voz clonada (XTTS-v2 local, CPU). Paso 1 de 2.

Uso:
  ~/.local/share/voz-xtts/bin/python herramientas/voz/generar.py            # las 11 frases
  ~/.local/share/voz-xtts/bin/python herramientas/voz/generar.py gol-1 tiro # solo esas

Lee frases.json ({archivo: texto}, en orden de importancia) y por cada una escribe:
  herramientas/voz/xtts/<archivo>.wav   → entrada para Seed-VC (convertir.py, paso 2)
  audio/<archivo>.mp3                   → lo que usa el juego (config.js → NARRADOR)
Ajustes de la variante A: tus 11 muestras, temperatura 0.70, speed 1.0 (otro valor la vuelve robótica).
"""
import json, os, subprocess, sys, time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent
CRUDAS, PREP, XTTS = AQUI / "muestras", AQUI / "muestras_variantes", AQUI / "xtts"
MODELO = Path.home() / ".local/share/voz-xtts/modelo"


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args], check=True)


def a_mp3(wav, mp3):
    """Volumen parejo, sin silencio al final, mp3 para el navegador."""
    ffmpeg("-i", str(wav), "-af",
           "loudnorm=I=-16:TP=-1.5,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,adelay=60",
           "-ac", "1", "-ar", "44100", "-b:a", "128k", str(mp3))


def muestras():
    PREP.mkdir(exist_ok=True)
    sil = "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.1"
    rutas = []
    for w in sorted(CRUDAS.glob("[0-9][0-9].wav")):
        dst = PREP / w.name
        if not dst.exists():
            ffmpeg("-i", str(w), "-af", f"highpass=f=60,{sil},areverse,{sil},areverse,dynaudnorm=f=250:g=15",
                   "-ac", "1", "-ar", "22050", str(dst))
        rutas.append(str(dst))
    if not rutas:
        sys.exit("No hay muestras en herramientas/voz/muestras/.")
    return rutas


def main():
    frases = json.loads((AQUI / "frases.json").read_text(encoding="utf-8"))
    pedidas = [a for a in sys.argv[1:] if not a.startswith("--")]
    if pedidas:
        frases = {k: v for k, v in frases.items() if k in pedidas}

    import numpy as np
    import soundfile as sf
    import torch
    import torchaudio

    def _cargar(ruta, *a, **k):  # torchcodec de PyPI pide CUDA; leemos con soundfile
        datos, sr = sf.read(str(ruta), dtype="float32", always_2d=True)
        return torch.from_numpy(datos.T.copy()), sr
    torchaudio.load = _cargar

    from TTS.tts.configs.xtts_config import XttsConfig
    from TTS.tts.models.xtts import Xtts

    torch.set_num_threads(int(os.environ.get("HILOS", os.cpu_count() or 4)))
    cfg = XttsConfig(); cfg.load_json(str(MODELO / "config.json"))
    m = Xtts.init_from_config(cfg)
    m.load_checkpoint(cfg, checkpoint_dir=str(MODELO), eval=True)
    gpt, emb = m.get_conditioning_latents(audio_path=muestras(), gpt_cond_len=30, gpt_cond_chunk_len=4, max_ref_length=30)

    XTTS.mkdir(exist_ok=True)
    for nombre, texto in frases.items():
        t0 = time.time()
        out = m.inference(texto, "es", gpt, emb, temperature=0.70, speed=1.0,
                          top_p=0.85, top_k=50, repetition_penalty=5.0, enable_text_splitting=True)
        wav = XTTS / f"{nombre}.wav"
        sf.write(wav, np.asarray(out["wav"], dtype=np.float32), 24000)
        a_mp3(wav, RAIZ / "audio" / f"{nombre}.mp3")
        print(f"XTTS {nombre}.mp3 ({time.time() - t0:.0f}s): {texto}", flush=True)
    print("XTTS_LISTO", flush=True)


if __name__ == "__main__":
    main()
