"""convertir.py — Pasa los audios de XTTS al timbre de tu voz con Seed-VC (CPU). Paso 2 de 2.

Uso:
  ~/.local/share/seed-vc/.venv/bin/python herramientas/voz/convertir.py --juego             # todo xtts/*.wav → audio/*.mp3
  ~/.local/share/seed-vc/.venv/bin/python herramientas/voz/convertir.py --juego gol-1 tiro  # solo esas
  ~/.local/share/seed-vc/.venv/bin/python herramientas/voz/convertir.py archivo.wav         # uno suelto → seedvc/salida/

Rápido por defecto: 10 pasos de difusión y referencia de 10 s (seedvc/referencia_corta.wav).
Los modelos se cargan una sola vez. No modifica Seed-VC: ajusta en memoria lo que en CPU falla
(Whisper en float16 y torchaudio.save, que en torchaudio >= 2.9 pide torchcodec).
"""
import argparse, json, os, subprocess, sys, time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent
SEEDVC = Path.home() / ".local/share/seed-vc"

p = argparse.ArgumentParser()
p.add_argument("entradas", nargs="*")
p.add_argument("--juego", action="store_true", help="convierte xtts/<nombre>.wav y reemplaza audio/<nombre>.mp3")
p.add_argument("--pasos", type=int, default=10, help="pasos de difusión: más = mejor y más lento (30 = máximo)")
p.add_argument("--cfg", type=float, default=0.7)
p.add_argument("--referencia", default=str(AQUI / "seedvc" / "referencia_corta.wav"))
p.add_argument("--salida", default=str(AQUI / "seedvc" / "salida"))
a = p.parse_args()

if a.juego:
    orden = list(json.loads((AQUI / "frases.json").read_text(encoding="utf-8")))
    pedidas = a.entradas or orden
    entradas = [str(AQUI / "xtts" / f"{n}.wav") for n in orden if n in pedidas and (AQUI / "xtts" / f"{n}.wav").exists()]
else:
    entradas = [str(Path(e).resolve()) for e in a.entradas]
referencia, salida = str(Path(a.referencia).resolve()), str(Path(a.salida).resolve())

os.chdir(SEEDVC)                      # Seed-VC busca ./checkpoints y ./configs
sys.path.insert(0, str(SEEDVC))
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")

import soundfile as sf
import torch
import torchaudio
import transformers

torch.set_num_threads(int(os.environ.get("HILOS", os.cpu_count() or 4)))

def _guardar(ruta, onda, sr, *x, **k):
    sf.write(ruta, onda.squeeze(0).numpy() if onda.dim() > 1 else onda.numpy(), sr)
torchaudio.save = _guardar

_orig = transformers.WhisperModel.from_pretrained.__func__
def _whisper_fp32(cls, *x, **k):
    k["torch_dtype"] = torch.float32
    return _orig(cls, *x, **k)
transformers.WhisperModel.from_pretrained = classmethod(_whisper_fp32)

import inference  # noqa: E402  (Seed-VC)

_modelos = None
_cargar = inference.load_models
def _una_vez(args):
    global _modelos
    if _modelos is None:
        _modelos = _cargar(args)
    return _modelos
inference.load_models = _una_vez


def a_mp3(wav, mp3):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav), "-af",
                    "loudnorm=I=-16:TP=-1.5,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,adelay=60",
                    "-ac", "1", "-ar", "44100", "-b:a", "128k", str(mp3)], check=True)


for e in entradas:
    t0 = time.time()
    inference.main(argparse.Namespace(
        source=e, target=referencia, output=salida, diffusion_steps=a.pasos, length_adjust=1.0,
        inference_cfg_rate=a.cfg, f0_condition=False, auto_f0_adjust=False, semi_tone_shift=0,
        checkpoint=None, config=None, fp16=False))
    nombre = Path(e).stem
    hecho = Path(salida) / f"vc_{nombre}_{Path(referencia).stem}_1.0_{a.pasos}_{a.cfg}.wav"
    if a.juego:
        a_mp3(hecho, RAIZ / "audio" / f"{nombre}.mp3")
        print(f"SEEDVC {nombre}.mp3 reemplazado ({time.time() - t0:.0f}s)", flush=True)
    else:
        print(f"SEEDVC {hecho.name} ({time.time() - t0:.0f}s)", flush=True)
print("SEEDVC_LISTO", flush=True)
