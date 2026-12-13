#!/usr/bin/env bash
# grabar.sh — Graba los bloques de GUION.md uno por uno en muestras/NN.wav
# Uso (en una terminal normal, no dentro de Claude):  bash herramientas/voz/grabar.sh [desde_bloque]
# ENTER empieza, ENTER corta. Después puedes escucharlo y repetirlo.
set -u
cd "$(dirname "$0")"
mkdir -p muestras
DISPOSITIVO="${MIC:-default}"   # p. ej. MIC=hw:0,6 si el default no capta nada

mapfile -t TITULOS < <(grep -E '^\*\*[0-9]{2} ·' GUION.md | sed 's/\*\*//g')
desde="${1:-1}"

for ((i = desde - 1; i < ${#TITULOS[@]}; i++)); do
  n=$(printf '%02d' $((i + 1)))
  while true; do
    clear
    echo "=== Bloque ${TITULOS[$i]} ==="
    echo
    # Texto del bloque: las líneas entre este título y el siguiente
    awk -v t="**$n ·" 'index($0,t)==1{on=1;next} /^\*\*[0-9][0-9] ·/{on=0} on' GUION.md | sed '/^$/d' | fold -s -w 80
    echo
    read -rp "ENTER para empezar a grabar (s = saltar, q = salir) " r
    [[ "$r" == q ]] && exit 0
    [[ "$r" == s ]] && break
    arecord -q -D "$DISPOSITIVO" -f S16_LE -r 48000 -c 1 "muestras/$n.wav" &
    pid=$!
    read -rp "🔴 Grabando... ENTER para cortar " _
    kill -INT "$pid" 2>/dev/null; wait "$pid" 2>/dev/null
    dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "muestras/$n.wav" 2>/dev/null)
    echo "Guardado muestras/$n.wav (${dur%.*} s)"
    read -rp "ENTER = siguiente · e = escucharlo · r = repetir " r
    if [[ "$r" == e ]]; then aplay -q "muestras/$n.wav"; read -rp "ENTER = siguiente · r = repetir " r; fi
    [[ "$r" == r ]] && continue
    break
  done
done
echo "¡Listo! Avísale a Claude que ya están las muestras."
