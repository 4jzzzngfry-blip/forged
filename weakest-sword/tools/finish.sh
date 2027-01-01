#!/bin/bash
# finish.sh build_dir segments_dir out.mp4 : join shots, burn subtitles, add mix
set -e; B=$(realpath "$1"); S=$(realpath "$2"); O=$3
node -e 'const t=JSON.parse(require("fs").readFileSync(process.argv[1]+"/timeline.json"));console.log(t.shots.map(s=>`file ${process.argv[2]}/${s.id}.mp4`).join("\n"))' "$B" "$S" > "$B/list.txt"
ffmpeg -v error -stats -y -f concat -safe 0 -i "$B/list.txt" -i "$B/mix.wav" -vf "subtitles=$B/subs.ass,format=yuv420p" -map 0:v -map 1:a -c:v libx264 -preset medium -crf ${CRF:-18} -maxrate 14M -bufsize 28M -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 320k -movflags +faststart -t 600 "$O"
