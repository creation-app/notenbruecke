#!/bin/bash
# Schneidet eine Aufnahme aus video-aufnahme.mjs zu einem Hochformat-Video mit Texten: video-schnitt.sh <ordner> <ausgabe.mp4> "<Text oben>" "<Text Mitte>" "<Text Ende>"
set -e; D=$1; OUT=$2; T1=$3; T2=$4; T3=$5
FONT=/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf
read S E OFF < <(python3 -c "import json;i=json.load(open('$D/info.json'));print(i['tStart']+1.0, i['tEnd'], i['audioStartEpoch']-i['frameT0'])")
LEN=$(python3 -c "print(round($E-$S,2))"); END3=$(python3 -c "print(round($LEN-3.5,2))")
TD=$(mktemp -d); printf "%s" "$T1" > $TD/1; printf "%s" "$T2" > $TD/2; printf "%s" "$T3" > $TD/3
DT="fontfile=$FONT:fontcolor=white:box=1:boxcolor=0x26364B@0.92:boxborderw=28:x=(w-text_w)/2"
ffmpeg -v error -y -f concat -safe 0 -i "$D/bilder.txt" -i "$D/ton.webm" -filter_complex "\
[0:v]fps=30,trim=start=$S:duration=$LEN,setpts=PTS-STARTPTS,\
drawtext=$DT:fontsize=74:y=410:textfile=$TD/1:enable='lt(t,3.2)',\
drawtext=$DT:fontsize=64:y=410:textfile=$TD/2:enable='between(t,3.2,$END3)',\
drawtext=$DT:fontsize=58:y=410:textfile=$TD/3:enable='gte(t,$END3)'[v];\
[1:a]adelay=$(python3 -c "print(int(max(0,$OFF)*1000))"):all=1,atrim=start=$S:duration=$LEN,asetpts=PTS-STARTPTS,loudnorm=I=-14:TP=-1.5[a]" \
-map "[v]" -map "[a]" -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart "$OUT"
echo "$OUT $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT")s"
