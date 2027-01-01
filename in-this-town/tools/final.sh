#!/bin/bash
# final.sh <workdir> <out.mp4>: join the shots in story order, letterbox to 1080p, burn subtitles, add the mix
set -e; W=$(realpath "$1"); O=$(realpath "$2")
python3 - "$W" <<'P'
import json, sys, subprocess
W = sys.argv[1]; T = json.load(open(W + '/timing.json')); bad = []
for s in T['shots']:
    n = int(subprocess.check_output(['ffprobe', '-v', 'error', '-count_packets', '-select_streams', 'v', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', f"{W}/seg/{s['id']}.mkv"]).split(b',')[0])
    if n != s['frames']: bad.append((s['id'], n, s['frames']))
assert not bad, bad
open(W + '/list.txt', 'w').write(''.join(f"file '{W}/seg/{s['id']}.mkv'\n" for s in T['shots'])); print('all', len(T['shots']), 'shots complete')
P
cd "$W"; ffmpeg -v error -y -f concat -safe 0 -i list.txt -i mix.wav -vf "scale=1920:804:flags=lanczos,unsharp=5:5:0.35,pad=1920:1080:0:138:black,ass=episode.ass" -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -r 24 -c:a aac -b:a 256k -ar 48000 -t 600 -movflags +faststart -metadata title="In This Town - Episode 1: The Town That Reset Every 24 Hours" "$O"
