"""generar.py — Clona tu voz con XTTS-v2 (local, CPU) y genera las frases del narrador.

Uso:
  ~/.local/share/voz-xtts/bin/python herramientas/voz/generar.py            # todas las frases
  ~/.local/share/voz-xtts/bin/python herramientas/voz/generar.py gol poste  # solo esas categorías
  ~/.local/share/voz-xtts/bin/python herramientas/voz/generar.py --prueba   # una frase de prueba

Lee las muestras de herramientas/voz/muestras/*.wav, las limpia (mono, 22 kHz, filtro de graves,
volumen parejo, sin silencios en los bordes), y escribe audio/narrador/<categoria>_<n>.mp3.
Al final imprime el bloque NARRADOR listo para config.js.
"""
import json, os, subprocess, sys
from pathlib import Path

os.environ.setdefault("COQUI_TOS_AGREED", "1")  # licencia CPML: uso no comercial

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent
MUESTRAS, LIMPIAS = AQUI / "muestras", AQUI / "muestras_limpias"
SALIDA = RAIZ / "audio" / "narrador"


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args], check=True)


def limpiar_muestras():
    LIMPIAS.mkdir(exist_ok=True)
    wavs = sorted(MUESTRAS.glob("*.wav"))
    if not wavs:
        sys.exit("No hay muestras en herramientas/voz/muestras/. Graba primero con grabar.sh.")
    quitar_silencio = "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.15"
    filtro = f"highpass=f=70,{quitar_silencio},areverse,{quitar_silencio},areverse,loudnorm=I=-18:TP=-2"
    salida = []
    for w in wavs:
        dst = LIMPIAS / w.name
        ffmpeg("-i", str(w), "-af", filtro, "-ac", "1", "-ar", "22050", str(dst))
        salida.append(str(dst))
    print(f"{len(salida)} muestras limpias en {LIMPIAS}")
    return salida


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    prueba = "--prueba" in sys.argv
    frases = json.loads((AQUI / "frases.json").read_text(encoding="utf-8"))
    if prueba:
        frases = {"prueba": ["¡Gooool! ¡Qué golazo en la Copa Arena! ¡El estadio se viene abajo!"]}
    elif args:
        frases = {k: v for k, v in frases.items() if k in args}

    muestras = limpiar_muestras()

    import torch
    from TTS.api import TTS

    torch.set_num_threads(os.cpu_count() or 4)
    print("Cargando XTTS-v2 (la primera vez descarga ~1.8 GB)...")
    tts = TTS("tts_models/multilingual/multi-dataset/xtts_v2").to("cpu")

    SALIDA.mkdir(parents=True, exist_ok=True)
    tmp = AQUI / "_tmp.wav"
    for cat, lista in frases.items():
        for i, texto in enumerate(lista, 1):
            nombre = f"{cat}_{i}.mp3"
            print(f"  {nombre}: {texto}")
            tts.tts_to_file(text=texto, speaker_wav=muestras, language="es", file_path=str(tmp),
                            temperature=0.75, speed=1.05, split_sentences=True)
            # Normaliza volumen y recorta silencio final
            ffmpeg("-i", str(tmp), "-af",
                   "loudnorm=I=-16:TP=-1.5,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse",
                   "-ac", "1", "-ar", "44100", "-b:a", "128k", str(SALIDA / nombre))
    tmp.unlink(missing_ok=True)

    if not prueba:
        todas = json.loads((AQUI / "frases.json").read_text(encoding="utf-8"))
        print("\nPega esto en src/config.js → NARRADOR:\n")
        print("export const NARRADOR = {")
        for cat, lista in todas.items():
            rutas = [f"'audio/narrador/{cat}_{i}.mp3'" for i in range(1, len(lista) + 1)
                     if (SALIDA / f"{cat}_{i}.mp3").exists()]
            print(f"  {cat}: [{', '.join(rutas)}],")
        print("};")
    print(f"\nListo: {SALIDA}")


if __name__ == "__main__":
    main()
