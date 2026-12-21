# TIT-TAR THE TORTA HUNTER — Progress

Last update: v1.4.0 released (December 21, 2026)

## Current state

The game is finished and playable in a browser in full screen on Windows and Mac.
Latest release: https://github.com/DCMiner-80/tittar-torta-hunter/releases/tag/v1.4.0

- Engine: plain TypeScript + Canvas 2D, built with Vite. Run with `bun run dev`, build with `bun run build`.
- Share with friends: `bun run share` (local network) or `bun run friend` (Cloudflare tunnel). No public host. Fixed share link: https://dcminer80.dpdns.org (named Cloudflare tunnel, set up with `bun run tunnel:setup`).

## What is in the game

- **Player TIT-TAR** — full-body photo sprite. Hunts 5 classic TORTAS (made from two women's photos), the KING TORTA and the TORTA POUNDER.
- **TORTAS** — hide in the concert festival and taunt TIT-TAR. They want Cheetos, Micheladas, or "both". Each classic Torta has her own name and color: ROSITA (pink), VERÓNICA (green), DORITA (orange), VIOLETA (violet), CELESTE (cyan); the color shows on her frame, glow, bow, name tag and edge marker.
- **Smarter Tortas** — they dodge incoming tacos by stepping to the open side, pick wander targets with a clear path, avoid walls and barns, and slide sideways when their way back is blocked.
- **Classic Torta special move (chancla)** — each classic Torta throws a chancla when TIT-TAR is within 430 px. A hit slows TIT-TAR (2.2 s) and blocks his tacos for a second; texts "¡TOMA CHANCLA!" and "¡AY, LA CHANCLA!". The barn safe space blocks it.
- **KING TORTA** — the sixth Torta (`public/images/king-torta.webp`). Bigger, gold-framed, with a crown and a deep Latina voice. She only says "Leave Me Alone I'm Starving" (recorded clip `king-starving.mp3`). If TIT-TAR gets close (112 / 132 / 150 px by difficulty), she gives him a massive heart attack for 7 / 10 / 12 seconds.
- **TORTA POUNDER** — the seventh Torta (`public/images/torta-pounder.webp`). Curvy Latina in a white crop top and tight blue jeans, with a blue frame and marker. Flirty Latina voice (`POUNDER_VOICE`, Google español) and her own sayings (`POUNDER_LINES`, `POUNDER_MATING_CALLS`, 16 clips `pounder-*`). Signature line: "If You Stopped To See This, You Are A Torta Pounder". Special move: when TIT-TAR is within 380 px she charges at him for 0.7 s; a hit gives 3 seconds of pounding ("TIT-TAR GOT POUNDED!!!", 205 BPM).
- **Snacks** — Flamin' Hot Cheetos and Micheladas give points and time.
- **Tacos** — TIT-TAR shoots tacos at the Tortas.
- **Hunt timer** — 14 seconds per hunt on Normal (20 Relaxed, 10 Hard), 4–5 seconds to stroke. In the last 5 seconds a heartbeat beeps, the monitor flashes, "TIT-TAR IS GETTING HUNGRY!" flashes and TIT-TAR says "I Need A Snack, Fast!".
- **Difficulty and Daily Hunt** — Relaxed / Normal / Hard buttons on the title screen (`DIFFICULTY`, saved in `tittar-diff`) change timer, stroke time, King Torta attack and reach, bacon count, Torta speed and barn timer. Daily Hunt builds today's map from the local date (`todayKey`, `dailySeed`), the same for every player, and marks the run on the win card.
- **Win card** — caught Tortas in their colors, score, time with NEW BEST!, time bonus, best score, best time (`tittar-best-time`), stroke count, mode and Daily Hunt date, ★ NO STROKE RUN! ★ badge for 0 strokes, and HUNT AGAIN / SHARE MY SCORE / TITLE buttons. Share uses the phone share sheet, else the clipboard, else shows a copy box.
- **Phone install and offline** — `public/manifest.webmanifest`, icons 180/192/512, service worker `public/sw.js` (offline play after first visit), and a "TURN YOUR PHONE SIDEWAYS" hint in portrait play.
- **Link preview** — open graph and Twitter card tags plus `public/images/og-tittar.jpg` (1200x630) for shared links.
- **THE CL@W OF DE@TH B@RN** — a death metal barn in each of the 4 quadrants of the map. Touch a barn and TIT-TAR says "AHHHH, my safe space! I am the Great TIT-TAR Torta Hunter!", spins about 3.6 seconds, and the snack timer jumps to 30 seconds. During the safe space only TIT-TAR's sounds are heard: the metal band, the Torta voices, pig oinks/burps and the other sounds are blocked.
- **Background** — metal festival with 12 speaker towers, 6 / 10 / 14 moving bacon slices (Relaxed / Normal / Hard), and a synth metal band (blast beat, cymbals, guitar) at `METAL_GAIN = 0.14`. The band ducks to `METAL_DUCK = 0.34` while anyone speaks and goes silent during the barn solo. Torta voices fade with distance from TIT-TAR; TIT-TAR's own lines stay at full volume.
- **Title screen** — rules and goals only, plus the title card: "Created By Developer: Doug Cimini", "a.k.a. ~Z3r0~Divisi0n~3rr0r~", repo link and GitHub icon.
- **Title music** — original Mega Man 2 style chiptune loop (`CHIP_GAIN = 0.0315`), kept at the old hunt music loudness. Starts on the first click or key on the title screen; pressing START directly skips it.
- **Voices** — 111 recorded mp3 clips in `public/audio/voice/` (recorded from real Google Chrome on Windows 11, so all browsers sound the same). Speech is sequential: nobody cuts another character off. Falls back to browser speech only if a clip is missing. Re-record with `scripts/record-voices.py` (Windows); `--only id1,id2` records just the listed clips.
- **New TIT-TAR lines** — `tit-low` "I Need A Snack, Fast!", `tit-catch` "¡Torta Atrapada! ¡Sí!", `tit-stroke` "¡Ay, Mi Corazón!", `tit-win` "¡Tortas Cazadas! I Am The Greatest!". They play even while the other chatter is paused. **Still to do:** record these 4 clips (Chrome's Google voices would not load during the recording runs); until then they use the browser voice fallback with the same pitch and rate. Run `python scripts/record-voices.py --only tit-low,tit-catch,tit-stroke,tit-win`, rebuild and commit the files.
- **Sound** — all other sounds are synthesized with Web Audio. Pig oinks and burps use `public/audio/pig-oink.mp3` and `burp.mp3`.
- **HUD** — ECG line, timer, score, best score saved in `tittar-best`. `M` mutes everything.
- **Controls** — keyboard and phone touch controls.
- **Speech lines** — intro: "The Great TIT-TAR Torta Hunter!"

## Where things are

- `src/main.ts` — all game code (about 4,450 lines): rendering, input, audio, metal band, chiptune, voices, modes, Daily Hunt, win card.
- `public/audio/voice/` — recorded speech clips (111 files; 4 new TIT-TAR clips still to record).
- `public/manifest.webmanifest`, `public/sw.js`, `public/icons/` — phone install and offline play.
- `public/images/og-tittar.jpg` — link-preview card (1200x630).
- `scripts/record-voices.py` — script that re-records the voices with Chrome on Windows 11 (`--only` for single clips).
- `scripts/friend-stay.ps1`, `scripts/friend-stop.ps1` — keep the share tunnel running in the background after Freebuff closes (`bun run friend:stay`, `bun run friend:stop`, Windows only).
- `scripts/tunnel-setup.mjs`, `scripts/named-tunnel.json` — fixed named-tunnel link (`bun run tunnel:setup`): https://dcminer80.dpdns.org.
- `README.md` — how to run, play, and share the game.

## Release history

| Version | Date | What changed |
| --- | --- | --- |
| v1.0.0 | earlier | First release |
| v1.1.0 | earlier | Main game features |
| v1.1.1 | Dec 20, 2026 | Recorded Chrome voice clips so every browser sounds the same |
| v1.1.2 | Dec 20, 2026 | Mega Man 2 style title tune; in-game music twice as loud |
| v1.2.0 | Dec 21, 2026 | KING TORTA and TORTA POUNDER; game renamed to TIT-TAR THE TORTA HUNTER; title screen and compact title card fixes; fixed share link https://dcminer80.dpdns.org |
| v1.3.0 | Dec 21, 2026 | THE CL@W OF DE@TH B@RN barn in each of the 4 quadrants; touching a barn blocks all other sounds so only TIT-TAR's sounds are heard |
| v1.3.1 | Dec 21, 2026 | Plaza lettering fits inside the mosh pit: "HEAVY METAL FESTIVAL" follows the top curve and "MOSH PIT" is brighter |
| v1.4.0 | Dec 21, 2026 | Difficulty modes, Daily Hunt, chancla and Pounder special moves, smarter Tortas, five named colored classic Tortas, low-timer warning, 4 new TIT-TAR lines (browser voice fallback for now), smarter band ducking and voice fade, new win card with share, phone install, offline play, landscape hint, link preview card |

How to make a new release:
1. Bump the version in `package.json`.
2. Run `bun run typecheck` and `bun run build`.
3. Zip `dist/client` to `.tools/tittar-v<version>.zip`.
4. Commit and push to `main`.
5. `gh release create v<version> .tools/tittar-v<version>.zip -R DCMiner-80/tittar-torta-hunter --target main`.

## Ideas / not done yet

- Record the 4 new TIT-TAR clips (`python scripts/record-voices.py --only tit-low,tit-catch,tit-stroke,tit-win`) when Chrome's Google voices load again, then rebuild and release.
- Pause (idea 6) and the reduce-motion / volume options (idea 13) were skipped on request.
- Possible next steps: pause, options, more Torta lines, a new enemy or level, or a high-score table.
