#!/usr/bin/env bash
# Stories de Instagram (1080 × 1920, zonas seguras) con música original: out/story/final/.
#  1) renderiza 01–07 y 09 en modo story (4 a la vez);
#  2) compone una pista por video (musica.py) y la mezcla; 08 usa el tutorial con su voz y música.
cd "$(dirname "$0")/../.."
export NODE_USE_ENV_PROXY=1
# RAPIDA=1 → versión más ágil (reloj 1.2 en vez de 1.5) en out/story-rapida/
PACE=${PACE:-1.5}; DIR=story; [ -n "$RAPIDA" ] && PACE=1.2 && DIR=story-rapida && export BPM=112
LOG=tools/pantalla/out-$DIR.log; : > "$LOG"
if [ "$1" != "--solo-musica" ]; then
{ echo "node tools/pantalla/v2/render-delivery.mjs --story --pace $PACE --out $DIR"
  for v in 05-los-mas-pedidos 02-lunes-a-miercoles 06-para-compartir 07-sumale 04-pedi-online 01-10-off 03-tablas-fin-de-semana; do echo "node tools/pantalla/render.mjs --story --pace $PACE --out $DIR --only $v"; done; } |
  xargs -P 4 -I{} sh -c '{} >> '"$LOG"' 2>&1 || echo "FALLÓ: {}" >> '"$LOG"
fi
cd tools/pantalla/out/$DIR && mkdir -p final musica
i=0
for v in 01-10-off 02-lunes-a-miercoles 03-tablas-fin-de-semana 04-pedi-online 05-los-mas-pedidos 06-para-compartir 07-sumale 09-delivery; do
  i=$((i+1))
  d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 $v.mp4)
  python3 ../../musica.py "$d" musica/$v.wav $i
  ffmpeg -y -loglevel error -i $v.mp4 -i musica/$v.wav -map 0:v -map 1:a -c:v copy -af "volume=-1.2dB,loudnorm=I=-14.5:TP=-2:LRA=11,alimiter=limit=0.8:attack=2:release=60:level=false,aresample=44100" -c:a aac -b:a 192k -shortest -movflags +faststart final/$v-story.mp4
  echo "✓ $v $d s" >> "../../../../$LOG"
done
cp ../story/tutorial-story-1080x1920.mp4 final/08-como-comprar-story.mp4
echo "FIN STORIES" >> "../../../../$LOG"
