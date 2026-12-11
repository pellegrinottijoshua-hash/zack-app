#!/usr/bin/env bash
# Prepara i pezzi di Zack per lo studio (public/zack/studio/), dalla cartella
# di Zack sul Desktop. Si rilancia quando cambia un personaggio o il logo.
#
#   bash scripts/prepara-zack-studio.sh
#
# - attesa/<pg>.mp4 + .webp: le presentazioni 3D, i primi 2,5 s (dopo arriva
#   il titolo) avanti e indietro: un giro di 5 s senza stacchi, per l'attesa.
# - volti/<nome>.webp: i personaggi 3D, quadrati, per i modelli.
# - logo/: la scritta e gli occhi del simbolo in tutte le espressioni usate.
set -euo pipefail

ZACK="$HOME/Desktop/zack the duck"
QUI="$(cd "$(dirname "$0")/.." && pwd)/public/zack/studio"
mkdir -p "$QUI/attesa" "$QUI/volti" "$QUI/logo"

for pg in zack gabbiano piccione gatto falena formica tartaruga; do
  in="$ZACK/EPISODI FINITI/Ep3d/presentazione_$pg.mp4"
  ffmpeg -v error -y -i "$in" -an \
    -filter_complex "[0:v]trim=0:2.5,setpts=PTS-STARTPTS,fps=24,scale=360:-2,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1[v]" \
    -map "[v]" -c:v libx264 -crf 30 -preset slow -pix_fmt yuv420p -movflags +faststart "$QUI/attesa/$pg.mp4"
  # Il primo fotogramma, per quando il video non parte (movimento ridotto).
  t=0.2; [ "$pg" = formica ] && t=1.8  # la formica entra dopo
  ffmpeg -v error -y -ss "$t" -i "$in" -frames:v 1 -vf scale=360:-2 "$QUI/attesa/$pg.png"
  cwebp -quiet -q 78 "$QUI/attesa/$pg.png" -o "$QUI/attesa/$pg.webp" && rm "$QUI/attesa/$pg.png"
done

# I ritagli delle tavole 3D (mondo-3d/sorgenti), centrati e quadrati.
for f in zack-fronte zack-trequarti zack-lato tortoise-fronte tortoise-lato pigeon-fronte pigeon-lato seagull-fronte seagull-lato seagull-i cat ant moth; do
  ffmpeg -v error -y -i "$ZACK/mondo-3d/sorgenti/$f.png" \
    -vf "crop='min(iw,ih)':'min(iw,ih)',scale=320:320" "$QUI/volti/$f.png"
  cwebp -quiet -q 80 "$QUI/volti/$f.png" -o "$QUI/volti/$f.webp" && rm "$QUI/volti/$f.png"
done

cp "$ZACK/loghi/svg/scritta/zack-logo_scritta_nero-trasparente.svg" "$QUI/logo/scritta.svg"
# Gli occhi della testa: panna, dentro l'ovale nero (come il logo originale).
for e in annoiato chiusi concentrato soldi stelle dispiaciuto sorpreso originale al-cielo guarda-sx guarda-dx; do
  cp "$ZACK/loghi/svg/espressioni/panna-trasparente/zack-occhi_$e.svg" "$QUI/logo/occhi-$e.svg"
done
# Sulla panna delle schede fallite: neri.
cp "$ZACK/loghi/svg/espressioni/nero-trasparente/zack-occhi_dispiaciuto.svg" "$QUI/logo/occhi-nero-dispiaciuto.svg"

du -sh "$QUI"/*
