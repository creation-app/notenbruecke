#!/bin/bash
# Setzt eine Aufnahme (video-aufnahme-en.mjs, 1080x1440) unter die Textkarten (reel-rahmen.mjs) zu einem 1080x1920-Reel.
# reel-schnitt-en.sh <aufnahme-ordner> <rahmen-ordner> <ausgabe.mp4> <ton: spiel|stumm> [max-sekunden]
# Karte 0: erste 3,2 s, Karte 1: Mitte, Karte 2: letzte 3,5 s. Spielfläche ab y=480, Texte nur darüber.
set -e; D=$1; R=$2; OUT=$3; TON=$4; MAX=${5:-60}
read S E OFF < <(python3 -c "import json;i=json.load(open('$D/info.json'));print(i['tStart']+1.0, i['tEnd'], i['audioStartEpoch']-i['frameT0'])")
LEN=$(python3 -c "print(round(min($E-$S,$MAX),2))"); E3=$(python3 -c "print(round($LEN-3.5,2))")
F=0.25
V="[1:v]fps=30,trim=start=$S:duration=$LEN,setpts=PTS-STARTPTS[g];[0:v][g]overlay=0:480[b];\
[2:v]format=rgba,fade=t=out:st=$(python3 -c "print(3.2-$F)"):d=$F:alpha=1[c0];\
[3:v]format=rgba,fade=t=in:st=3.2:d=$F:alpha=1,fade=t=out:st=$(python3 -c "print($E3-$F)"):d=$F:alpha=1[c1];\
[4:v]format=rgba,fade=t=in:st=$E3:d=$F:alpha=1[c2];\
[b][c0]overlay=0:0:enable='lt(t,3.2)'[x0];[x0][c1]overlay=0:0:enable='between(t,3.2,$E3)'[x1];[x1][c2]overlay=0:0:enable='gte(t,$E3)',format=yuv420p,fade=t=in:st=0:d=0.15[v]"
IMG="-loop 1 -framerate 30 -t $LEN -i"
if [ "$TON" = spiel ]; then
  A="[5:a]adelay=$(python3 -c "print(int(max(0,$OFF)*1000))"):all=1,atrim=start=$S:duration=$LEN,asetpts=PTS-STARTPTS,loudnorm=I=-14:TP=-1.5,afade=t=out:st=$(python3 -c "print($LEN-0.6)"):d=0.6[a]"
  ffmpeg -v error -y $IMG "$R/rahmen.png" -f concat -safe 0 -i "$D/bilder.txt" $IMG "$R/karte-0.png" $IMG "$R/karte-1.png" $IMG "$R/karte-2.png" -i "$D/ton.webm" \
    -filter_complex "$V;$A" -map "[v]" -map "[a]" -t $LEN -r 30 -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart "$OUT"
else
  # stumm: leere Tonspur, damit Instagram den gewählten Sound sauber darunterlegt
  ffmpeg -v error -y $IMG "$R/rahmen.png" -f concat -safe 0 -i "$D/bilder.txt" $IMG "$R/karte-0.png" $IMG "$R/karte-1.png" $IMG "$R/karte-2.png" -f lavfi -t $LEN -i anullsrc=r=48000:cl=stereo \
    -filter_complex "$V" -map "[v]" -map 5:a -t $LEN -r 30 -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart "$OUT"
fi
echo "$OUT $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT")s"
