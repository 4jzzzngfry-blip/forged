# The Weakest Sword, Episode 1

A 10-minute animated 3D episode made entirely from code. There is no stock footage, no Roblox assets and no AI-generated images: the characters, sets, swords and effects are built and animated in three.js.

- `docs/EPISODE-01.md`: screenplay, then every shot with narration, dialogue, visuals, action, camera, animation prompt, sound and timing
- `docs/SERIES-BIBLE.md`: character references, world rules, hidden clues, ten-episode plan
- `docs/EPISODE-01.srt`: subtitles to upload to YouTube
- `episode01.mjs`: the single source for script, shots, sound cues and timing

## Rebuild
```
npm install                                             # also needs Playwright + Chromium, ffmpeg, Python
python tools/tts.py ep.json <voice model> takes/        # node tools/dump.mjs writes ep.json
python tools/tts.py tools/crowd.json <voice model> crowd # laughs, gasps, cheers
python tools/voice.py ep.json <speaker model> build takes/
node tools/layout.mjs build                             # locks timing: 14,400 frames
python tools/music.py <music model> music
python tools/mix.py build music crowd build/mix.wav
BUILD=build node tools/render.mjs segments 2 all        # resumable, one file per shot
node tools/docs.mjs build && bash tools/finish.sh build segments out.mp4
```
To make Episode 2, copy `episode01.mjs`, write new shots, and reuse the cast in `src/avatar.js`.

## Credits and licences
Voices: Qwen3-TTS VoiceDesign (Apache 2.0), synthetic voices designed from text. Music: ACE-Step 1.5 (MIT). Sound effects: synthesised in `tools/sfx.py`. Fonts: Cinzel and Rajdhani (SIL OFL). 3D engine: three.js (MIT).
