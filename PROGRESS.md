# TIT-TAR THE TORTA HUNTER — Progress

Last update: v2.1.0 released (December 22, 2026)

## Current state

The game is finished and playable in a browser in full screen on Windows and Mac.
Latest release: https://github.com/DCMiner-80/tittar-torta-hunter/releases/tag/v2.1.0

**v2.1.0 release notes:**
- **All 10 fun additions:** slow-mo finish (camera zoom, confetti, big callouts), hidden golden taco (+250, timer refill or +8 s Time Attack, GOLDEN outfit), Boss Rush (King Torta first, Torta Pounder after 1.5 s), Endless Hunt (Tortas respawn after 1.6 s, hunt ends when the snack timer hits zero), challenge links (`?ch=<seed>&by=<initials>&sc=<score>&tm=<centiseconds>` + CHALLENGE A FRIEND button), TORTA ABUELA (10th Torta, rolling pin from 520 px slows 2.6 s), Afterparty map (purple/neon, walls/stands/towers/cars/trees, 206 BPM riff), World Top 10 (share server `/api/win` + `/api/leaderboard`, `.tools/leaderboard.json`), daily missions (3 per day from `MISSION_DEFS`, +150/+200 points, CAMPEON outfit + DAILY HERO achievement), and outfit/achievement growth to 8 outfits and 16 achievements.
- **No new voice recordings:** TORTA ABUELA reuses the `torta3` voice clips at pitch 0.78 and rate 0.88 (`ABUELA_VOICE`); the new sound effects (`finalCatch`, `golden`, `rodilloThrow`) are synthesised with Web Audio.
- **World Top 10:** `scripts/share.mjs` now serves `/api/win` (POST, validated, max 2000 rows) and `/api/leaderboard` (GET, world top 10, today's top 5, wins, players, no-store). Rows with the same `run` id replace the earlier row, so saving initials on the win card updates the row instead of duplicating it. `public/sw.js` bypasses `/api/` and bumps the cache to `tittar-shell-v8`.
- **Title card fit:** merged and shortened rule lines; desktop compact layout now applies up to 1100 px tall and the card is 920x604 (was 920x622 in v2.0.3) and fits 1024x768, 1400x900, 1440x900 and 1920x1080 without scrolling. Phones still fit (landscape two columns, upright two-column rules); the outfit group wraps so 8 outfits never overflow at 390x844.
- **Checks:** `bun run typecheck` and `bun run build` pass. Headless Chrome (Playwright, Windows) checks for all new features and regressions: 64/64 pass, no page errors (Cloudflare RUM CORS noise from the local port is filtered). Share server API tested with curl: static page 200, empty board, POST wins, same-run replace (1 row, wins 1, players 1), ranking order, old-day today list empty, bad name/json 400, GET `/api/win` 405, `Cache-Control: no-store`. Failures found and fixed while testing: title card was 715 px tall on desktop; phone outfit row overflowed 4 px at 390x844. Screenshots checked: desktop title, phone portrait/landscape, win card, unlocked outfits, Endless win, Afterparty map, slow-mo finish, Boss Rush win, sideways play. Test data `.tools/leaderboard.json` removed after the API checks. Not tested on a real iPhone or inside Facebook/Messenger.
- Release zip: `.tools/tittar-v2.1.0.zip` (built from `dist/client`).

**v2.0.3 release notes:**
- **Visitor counts:** the Cloudflare Web Analytics snippet is now in `index.html` before `</body>` (token `e1e490e49b914eb7a724c91e235b66a0`). The Cloudflare dashboard for `dcminer80.dpdns.org` shows visits, unique visitors, countries, devices, browsers and referrers. It does not show names and does not count START THE HUNT taps. No game code changed.
- `public/sw.js` cache bumped to `tittar-shell-v7`.
- Checks: `bun run typecheck` and `bun run build` pass. Built `dist/client/index.html` contains the beacon. Headless Chromium on the built page loaded `beacon.min.js` (200) and sent the RUM visit POST; the only console error was a CORS mismatch from the local test port (the RUM endpoint replies with the origin without its port). A preflight with the real origin `https://dcminer80.dpdns.org` returns a matching `Access-Control-Allow-Origin`, so the visit request passes on the shared link. The game title loaded with no page errors.
- Release zip: `.tools/tittar-v2.0.3.zip` (built from `dist/client`).

**v2.0.2 release notes:**
- **Facebook and Messenger play:** in-app browsers (Facebook, Messenger, Instagram, etc.) that keep the page upright in portrait now turn the game 90° sideways while a hunt is on, so it fills the phone held sideways. A short turn hint shows for 4.5 s. The pause card fits the 956x440 play area in two columns; the win card uses compact styles and scrolls. Normal Safari/Chrome portrait keeps the old turn hint; landscape and desktop are unchanged.
- `public/sw.js` cache bumped to `tittar-shell-v6`.
- Checks: `bun run typecheck` and `bun run build` pass. Playwright touch test for sideways play: 15/15 pass. Title fit test: 26/26 pass.
- Release zip: `.tools/tittar-v2.0.2.zip` (built from `dist/client`).

**v2.0.1 release notes:**
- **Phone title screen:** the start card fits the phone frame in landscape (two columns: start card left, rules right) and upright (one compact card, rules in two columns). No scrolling to reach START THE HUNT, modes, outfits or tools. Short screens (browser bars, smaller phones) scale the card to fit via `fitTitleCard` (`zoom`, max 3 steps, turns itself off if zoom is unsupported). Desktop title card unchanged.
- `public/sw.js` cache bumped to `tittar-shell-v5`.
- Checks: `bun run typecheck` and `bun run build` pass. Playwright touch test on the title fit: 26/26 pass (landscape 956x440, 932x430, 956x390, 844x390, 667x375; upright 440x956, 390x844, 440x760, 390x700; rotate both ways; desktop 1024x768, 1400x900, 1440x900, 1920x1080 unchanged).
- Release zip: `.tools/tittar-v2.0.1.zip` (built from `dist/client`).

**v2.0.0 release notes:**
- **Phone controls fix:** dragging on the screen only moves TIT-TAR. On a phone he shoots only while the 🌮 FIRE button is held. Mouse and keyboard shooting are unchanged.
- **iPhone voice fixes:** all 115 clips decode one at a time (needed line first); the 4 TIT-TAR clips are re-encoded to 44.1 kHz mono 64 kbps MP3 (same as the other 111); a failed decode falls back to an Audio element; the audio context restarts after lock or app switch; a safety timer frees the voice queue; early lines no longer drop to the browser voice.
- `public/sw.js` cache bumped to `tittar-shell-v4`; meta descriptions updated to nine Tortas.
- Checks: `bun run typecheck` and `bun run build` pass. Playwright Chromium touch test: 17/17 pass, no page errors.
- Release zip: `.tools/tittar-v2.0.0.zip` (built from `dist/client`).

**v1.6.0 release notes (included in v2.0.0):**
- 13 new features (see "v1.6.0 features" below). `bun run typecheck` and `bun run build` pass. Headless feature checks: 54/54 pass, no page exceptions (two clean runs).
- Title screen size and style unchanged: compact card is 626 px tall (v1.5.1 was 638 px) and fits 1024x768, 1280x720, 1366x768, 1400x900 and 1440x900 without scrolling.
- `public/sw.js` cache bumped to `tittar-shell-v3`. Four new TIT-TAR clips added in `public/audio/voice/` (115 clips total).
- Release zip: `.tools/tittar-v1.6.0.zip` (built from `dist/client`).

- Engine: plain TypeScript + Canvas 2D, built with Vite. Run with `bun run dev`, build with `bun run build`.
- Share with friends: `bun run share` (local network) or `bun run friend` (Cloudflare tunnel). No public host. Fixed share link: https://dcminer80.dpdns.org (named Cloudflare tunnel, set up with `bun run tunnel:setup`).

## What is in the game

- **Player TIT-TAR** — full-body photo sprite. Hunts 5 classic TORTAS (made from two women's photos), the KING TORTA, the TORTA POUNDER, the TORTA LOCA, the TORTA TWINS and TORTA ABUELA (ten Tortas per normal hunt).
- **TORTAS** — hide in the concert festival and taunt TIT-TAR. They want Cheetos, Micheladas, or "both". Each classic Torta has her own name and color: ROSITA (pink), VERÓNICA (green), DORITA (orange), VIOLETA (violet), CELESTE (cyan); the color shows on her frame, glow, bow, name tag and edge marker. TORTA LOCA (orange-red) runs away when TIT-TAR is within 380 px, even when he has both snacks. TORTA TWINS (lime) splits into two small TWIN Tortas on the first taco hit.
- **Smarter Tortas** — they dodge incoming tacos by stepping to the open side, pick wander targets with a clear path, avoid walls and barns, and slide sideways when their way back is blocked.
- **Classic Torta special move (chancla)** — each classic Torta throws a chancla when TIT-TAR is within 430 px. A hit slows TIT-TAR (2.2 s) and blocks his tacos for a second; texts "¡TOMA CHANCLA!" and "¡AY, LA CHANCLA!". The barn safe space blocks it.
- **KING TORTA** — the sixth Torta (`public/images/king-torta.webp`). Bigger, gold-framed, with a crown and a deep Latina voice. She only says "Leave Me Alone I'm Starving" (recorded clip `king-starving.mp3`). If TIT-TAR gets close (112 / 132 / 150 px by difficulty), she gives him a massive heart attack for 7 / 10 / 12 seconds.
- **TORTA POUNDER** — the seventh Torta (`public/images/torta-pounder.webp`). Curvy Latina in a white crop top and tight blue jeans, with a blue frame and marker. Flirty Latina voice (`POUNDER_VOICE`, Google español) and her own sayings (`POUNDER_LINES`, `POUNDER_MATING_CALLS`, 16 clips `pounder-*`). Signature line: "If You Stopped To See This, You Are A Torta Pounder". Special move: when TIT-TAR is within 380 px she charges at him for 0.7 s; a hit gives 3 seconds of pounding ("TIT-TAR GOT POUNDED!!!", 205 BPM).
- **Snacks** — 12 Cheetos, 12 Micheladas, 4 Churros (freeze Tortas 3 s), 4 Salsas (wide tacos 6 s) and 4 Agua frescas (+5 s above the full timer or +5 s Time Attack). 2 piñatas per map: a taco hit breaks one (+100) and drops a free random snack.
- **Tacos** — TIT-TAR shoots tacos at the Tortas.
- **Hunt timer** — 14 seconds per hunt on Normal (20 Relaxed, 10 Hard), 4–5 seconds to stroke. In the last 5 seconds a heartbeat beeps, the monitor flashes, "TIT-TAR IS GETTING HUNGRY!" flashes and TIT-TAR says "I Need A Snack, Fast!".
- **Difficulty and Daily Hunt** — Relaxed / Normal / Hard buttons on the title screen (`DIFFICULTY`, saved in `tittar-diff`) change timer, stroke time, King Torta attack and reach, bacon count, Torta speed and barn timer. Daily Hunt builds today's map from the local date (`todayKey`, `dailySeed`), the same for every player, and marks the run on the win card.
- **Win card** — caught Tortas in their colors, score, time with NEW BEST!, time bonus, run bonuses, best combo, best score, best time (`tittar-best-time`), stroke count, mode (difficulty, round, Torta Rush, Backstage, El Mercado, Daily Hunt date, Time Attack), ★ NO STROKE RUN! ★ badge for 0 strokes, Daily Hunt medal note, unlock messages, new achievements, initials box for a Top 10 score, Top 10 table, and HUNT AGAIN / SAVE SCORE CARD / SHARE MY SCORE / TITLE buttons (plus NEXT ROUND ▶ after a Nightmare win). SAVE SCORE CARD downloads a 1200x630 PNG (`drawScoreCard`, `saveScoreCard`). Share uses the phone share sheet, else the clipboard, else shows a copy box.
- **Pause and options** — `P`, `Esc` or the ⏸ button pauses a hunt (freezes timers and audio). Pause card: RESUME / RESTART / TITLE plus options. Options (title ⚙ OPTIONS button or pause card): sliders for music, voices and sound effects, a reduce-motion checkbox (no quake shake, no screen shake translate, static warning pulse, no CSS quake/card/bump animation), a captions checkbox (spoken lines shown in the `#captions` bar) and key rebinding for Shoot / Pause / Mute / Full screen (`settings.keys`, click a key then press the new key; Esc cancels; Esc always pauses). Saved in `tittar-opts`. Audio routing: `musicGain` (hunt band + title chiptune), `sfxGain` (all other sounds and world bus), `voiceTitGain` and `voiceWorldGain` (Torta voices, muted at the barn).
- **Power-ups** — Cheetos give 8 s of spicy triple tacos; Michelada gives 5 s speed boost (x1.35); every snack sends a 4 s Torta radar ping (edge markers and pulsing rings show hidden Tortas); catching a Torta gives a 6 s shield and 2.5 s speed. The shield blocks one bad event (hunt stroke, bacon, chancla, King heart attack, Pounder charge) and shows `¡SHIELD! ¡ESCUDO!`. Active power-ups show as chips above the heart monitor.
- **Combo and score chase** — Torta catches within 7 s of each other build a combo up to x5 (500 x multiplier). King catch +300, Pounder catch +200, no-stroke run +1000 (added in `finishRun`). Top 10 score table with 3-letter initials (`tittar-scores`, `tittar-name`), shown on the win card and on the title 🏆 TOP 10 card.
- **Daily Hunt medals and history** — gold ≤ 1:20, silver ≤ 1:55, bronze ≤ 2:40 (`DAILY_MEDALS`, `medalFor`). Best daily results are stored in `tittar-daily`, shown on the win card, on the Daily Hunt title button (today's medal emoji) and in the TOP 10 card history.
- **Second stage and Torta Rush** — FESTIVAL or BACKSTAGE stage (`tittar-stage`): backstage has a dark stage floor, BACKSTAGE BASH / CREW ONLY plaza, 9 STAGE barricade walls (`kind: 'wall'`), fewer towers/cars/trees. TORTA RUSH (`tittar-rush`): all Tortas start discovered with short attack timers, hunt timer halved (at least 5 s), Tortas 15% faster.
- **Unlockables** — TIT-TAR outfits: CLASSIC (free), NEON (2500 best score), FIESTA (5000 best score), HEAVY METAL (win on Hard), LUCHA (win a gold Daily Hunt medal), MARIACHI (win on Backstage), GOLDEN (find the hidden golden taco) and CAMPEON (finish all 3 daily missions in one day). A Hard win also unlocks NIGHTMARE mode (hunt 8 s, stroke 6 s, King 14 s / 160 px, 18 bacon, 1.25x Torta speed, barn 20 s). Saved keys `tittar-hardwin`, `tittar-outfit`, `tittar-backwin`; win card shows UNLOCKED messages.
- **Phone play** — 96 px 🌮 FIRE button at bottom right on touch screens (hold it to shoot at the nearest snack or Torta), 52 px mute/pause/full buttons on coarse pointers, plus the earlier rotate hint. Dragging the canvas only moves TIT-TAR; it never shoots.
- **Phone install and offline** — `public/manifest.webmanifest`, icons 180/192/512, service worker `public/sw.js` (offline play after first visit), and a "TURN YOUR PHONE SIDEWAYS" hint in portrait play. Touch screens also get bigger mute/pause/full buttons and a big 🌮 FIRE button.
- **Link preview** — open graph and Twitter card tags plus `public/images/og-tittar.jpg` (1200x630) for shared links.
- **THE CL@W OF DE@TH B@RN** — a death metal barn in each of the 4 quadrants of the map. Touch a barn and TIT-TAR says "AHHHH, my safe space! I am the Great TIT-TAR Torta Hunter!", spins about 3.6 seconds, and the snack timer jumps to 30 seconds. During the safe space only TIT-TAR's sounds are heard: the metal band, the Torta voices, pig oinks/burps and the other sounds are blocked.
- **Background** — metal festival with 12 speaker towers, 6 / 10 / 14 moving bacon slices (Relaxed / Normal / Hard), and a synth metal band (blast beat, cymbals, guitar) at `METAL_GAIN = 0.14`. The band ducks to `METAL_DUCK = 0.34` while anyone speaks and goes silent during the barn solo. Torta voices fade with distance from TIT-TAR; TIT-TAR's own lines stay at full volume.
- **Title screen** — rules and goals only, plus the title card: "Created By Developer: Doug Cimini", "a.k.a. ~Z3r0~Divisi0n~3rr0r~", repo link and GitHub icon.
- **Title music** — original Mega Man 2 style chiptune loop (`CHIP_GAIN = 0.0315`), kept at the old hunt music loudness. Starts on the first click or key on the title screen; pressing START directly skips it.
- **Voices** — 115 recorded mp3 clips in `public/audio/voice/`. 111 clips were recorded from real Google Chrome on Windows 11; the 4 key-moment TIT-TAR clips (`tit-low.mp3`, `tit-catch.mp3`, `tit-stroke.mp3`, `tit-win.mp3`) were made with Microsoft Edge TTS `en-GB-OliverNeural` through `edge-tts`, pitched down, because Chrome's Google voices did not load. All 115 clips are MPEG-1 Layer III, 44.1 kHz, mono, 64 kbps (the 4 Edge clips were re-encoded to match). Clips decode one at a time through a queue (`decodeVoiceClip`, `pumpVoiceDecode`); the line about to play goes to the front. If Web Audio cannot decode a clip, `playVoiceElement` plays the mp3 with an Audio element. Speech is sequential: nobody cuts another character off. Falls back to browser speech only if a clip is missing. Re-record with `scripts/record-voices.py` (Windows); `--only id1,id2` records just the listed clips.
- **Sound** — all other sounds are synthesized with Web Audio. Pig oinks and burps use `public/audio/pig-oink.mp3` and `burp.mp3`.
- **HUD** — ECG line, timer, score, best score saved in `tittar-best`. `M` mutes everything.
- **Controls** — keyboard and phone touch controls.
- **Speech lines** — intro: "The Great TIT-TAR Torta Hunter!"

## Where things are

- `src/main.ts` — all game code (about 6,560 lines): rendering, input, audio, metal band, chiptune, voices, modes, Daily Hunt, win card, guide, tutorial, achievements, score card.
- `public/audio/voice/` — recorded speech clips (115 files).
- `public/manifest.webmanifest`, `public/sw.js`, `public/icons/` — phone install and offline play.
- `public/images/og-tittar.jpg` — link-preview card (1200x630).
- `scripts/record-voices.py` — script that re-records the voices with Chrome on Windows 11 (`--only` for single clips).
- `scripts/friend-stay.ps1`, `scripts/friend-stop.ps1` — keep the share tunnel running in the background after Freebuff closes (`bun run friend:stay`, `bun run friend:stop`, Windows only).
- `scripts/tunnel-setup.mjs`, `scripts/named-tunnel.json` — fixed named-tunnel link (`bun run tunnel:setup`): https://dcminer80.dpdns.org.
- `README.md` — how to run, play, and share the game.

## v1.6.0 features (released)

1. **4 TIT-TAR voice clips** — `tit-low.mp3`, `tit-catch.mp3`, `tit-stroke.mp3`, `tit-win.mp3` via `edge-tts` `en-GB-OliverNeural` (pitch -25/-25/-34/-27 Hz, rate +0/+2/-10/-4%). 115 clips total, all decode in Chrome.
2. **Field Guide** — title 📖 FIELD GUIDE button: 5 Torta rows and 8 snack/power-up rows.
3. **Tutorial** — calm practice run with 4 steps, top hint bar, SKIP (X), Esc/X skip, returns to title after the first catch. 1 Torta, Cheetos and Michelada near the start, no bacon within 650 px.
4. **2 outfits** — LUCHA (gold Daily Hunt medal, `goldMedalEarned()`) and MARIACHI (win on Backstage, `tittar-backwin`). Outfits now 6.
5. **3 snacks** — Churros (3 s freeze, no Torta movement), Salsa (6 s wide tacos, 1.75x hit radius), Agua fresca (+5 s above the full timer or +5 s on the Time Attack clock). 4 of each per map; chips `.pw.freeze` and `.pw.salsa`.
6. **Piñatas** — 2 per map (`PINATA_COUNT`), taco hit breaks one (splash, +100, random snack drop).
7. **TORTA LOCA and TORTA TWINS** — 9 Tortas per normal hunt; Loca flees within 380 px even with both snacks (speed 235); Twins splits into two small TWIN Tortas on the first taco hit (they count as 2 catches).
8. **Time Attack** — title ⏱ TIME ATTACK toggle (`tittar-timeattack`); 90 s clock, no snack timer, caught Tortas respawn after 2.4 s, run ends at 0 with "TIME'S UP!"; no time bonus, best time or hunt achievements.
9. **Nightmare endless rounds** — after a Nightmare win, NEXT ROUND ▶ button; round N adds N-1 classic Tortas, hunt limit max(4, 8-(N-1)); saved in `tittar-nmround`, resets to 1 when another difficulty is picked.
10. **El Mercado map** — third stage with 9 ANTOJITOS stands (`kind: 'stand'`), warm floor/roads/plaza, "EL MERCADO / SNACK ALLEYS" lettering, fewer towers/cars/trees (`tittar-stage`).
11. **Achievements** — 11 ids (`first`, `nostroke`, `combo5`, `speed`, `lightning`, `top10`, `allmodes`, `gold`, `nightmare`, `mercado`, `backstage`), saved in `tittar-ach`, `justAch` shown on the win card, grid on the TOP 10 card.
12. **Share score card** — `drawScoreCard()` (1200x630) and `saveScoreCard()`; SAVE SCORE CARD button downloads `tittar-score-<score>.png`.
13. **Options: captions + key rebinding** — `#captions` bar, captions checkbox in `tittar-opts`; Shoot / Pause / Mute / Full screen rebinding (`settings.keys`, defaults Space / P / M / F), title rules show the new keys; typed initials are ignored by the game keys.

## v2.0.0 fixes (released)

- **Phone drag no longer shoots:** `wantFire` in `src/main.ts` no longer includes `(touch.id >= 0 && autoTarget !== null)`. Dragging on the canvas only moves TIT-TAR. The FIRE button (`fireHeld`) still aims at the nearest snack/Torta and shoots. Added `-webkit-user-select`, `-webkit-touch-callout` and tap-highlight rules for `#fire`, plus `contextmenu` prevention.
- **iPhone voice fixes:** "some voices do not work properly" on iPhone 15 Pro Max (the user plays in Chrome on iPhone; Chrome on iPhone runs on Apple's WebKit engine, the same engine as Safari). Causes: 115 parallel `decodeAudioData` calls on the first tap, MPEG-2 24 kHz 48 kbps clips for the 4 TIT-TAR lines, no fallback when a decode failed, and an `AudioContext` left suspended/interrupted/silent after lock or app switch. Fixes:
  - Voice clips decode one at a time with a single queue, the needed line jumps to the front, and the 2 pig/burp samples do not decode twice (`samplePending`).
  - Re-encoded `tit-low.mp3`, `tit-catch.mp3`, `tit-stroke.mp3`, `tit-win.mp3` with ffmpeg/libmp3lame to MPEG-1 Layer III, 44.1 kHz mono 64 kbps (same as the other 111 clips).
  - If decode fails (or returns nothing within 4 s), `playVoiceElement` plays `/audio/voice/<id>.mp3` with an `Audio` element; a safety timer frees the voice queue if `onended` is lost.
  - `ensureAudio` resumes any non-running state (including iOS `interrupted`); after the page is hidden, the next tap rebuilds the `AudioContext` (`resetAudioContext`), keeping decoded voice buffers. `visibilitychange` clears held input.
  - `queueVoiceClip` checks the known clip list (`VOICE_CLIP_SET`) instead of waiting for the raw file, so early lines do not drop to the browser voice.
  - `public/sw.js` cache bumped `tittar-shell-v3` → `tittar-shell-v4` so phones pick up the new build.
- **Checks:** `bun run typecheck` and `bun run build` pass. Playwright Chromium (touch-enabled 844x390 context): 17/17 checks pass, including at most 3 decodes at once (2 samples + 1 voice), all 115 clips decoding, drag-only movement with zero tacos, FIRE shoots and stops on release, mouse still shoots, context rebuild after hidden, Audio element fallback when decode always fails, no page errors.

## v2.0.1 changes (released)

- **Phone title screen fits the phone frame:** the title card was 624 px tall at 956x440 landscape and 1273 px tall at 440x956 upright, so it always scrolled. Added phone-only CSS at the end of `src/game.css`: landscape (`pointer: coarse`, orientation landscape, max-height 500px) uses a two-column grid (start card left, rules right, credits under the rules); upright (`pointer: coarse`, orientation portrait, max-width 520px) uses one compact card with the rules in two columns. Safe-area padding for notches. Desktop media queries and the desktop compact card are untouched.
- **Fit check:** `fitTitleCard()` in `src/main.ts` runs after `renderTitle()`, on the card's `animationend`, on `resize`, `orientationchange` and `visualViewport` resize. Only on near phones (`pointer: coarse` and width <= 520 or height <= 500); scales the card with CSS `zoom` only when it still does not fit (max 3 steps, min 0.5, restores and stops if the browser ignores `zoom`).
- **Checks:** `bun run typecheck` and `bun run build` pass. Playwright touch test (`/tmp/pw/test-title-fit.mjs`): 26/26 pass. At 956x440: card 940x~399, overlay scroll 0x0, all buttons on screen; tapping HARD selects it; tapping START THE HUNT starts the hunt. Also fits 932x430, 956x390, 844x390, 667x375, 440x956, 390x844, 440x760, 390x700. Rotation landscape -> portrait -> landscape refits each time. Desktop 1024x768, 1400x900 and 1440x900 stay 920 wide, 622 tall, no zoom; 1920x1080 keeps the full 660-wide card.
- Screenshots checked: landscape 956x440, portrait 440x956, landscape 956x390, 667x375 (emoji show as boxes only because the test computer has no emoji font).

## v2.0.2 changes (released)

- **In-app browser sideways play:** Facebook and Messenger in-app browsers on a phone do not rotate the page, so `#rotate-hint` showed and the game stayed in a tall portrait view. `src/main.ts`: `resize()` now sets `sideways` when a run is on (`#app.playing`), the window is upright (`innerWidth < innerHeight`), `(pointer: coarse)` matches and the user agent is an in-app browser (`IN_APP_UA`: FBAN, FBAV, FB_IAB, Messenger, Instagram, Line/, MicroMessenger, Snapchat, TikTok, Android `; wv)`). In sideways mode `#app.sideways` gets inline width/height swapped and CSS rotates it 90° around the window center; `view.w/h`, canvas size and zoom use the swapped landscape sizes. `startRun()`, `startTutorial()` and `toTitle()` call `resize()` so the game turns on play and the title comes back upright. If the app can really rotate to landscape, `resize()` removes sideways by itself.
- **Input mapping:** `pointerPos(e)` maps window touch/mouse positions into game pixels in sideways mode (`x = clientY`, `y = view.h - clientX`), used by the canvas pointer handlers. The FIRE button and overlay buttons hit-test normally in the rotated DOM. Drag direction and no-shoot-on-drag behave as in landscape.
- **CSS (`src/game.css`):** `#app.sideways` rotation; turn hint shows in sideways play for 4.5 s (`sideHint` fade); pause card (`pause-card`, added in `renderPause()`) becomes a two-column grid that fits 956x440 with RESUME visible; win card and buttons use compact sizes inside the turned screen; tutorial bar top back to 78px.
- **Checks:** `bun run typecheck` and `bun run build` pass. Playwright touch test (`/tmp/pw/test-sideways.mjs`, Messenger iOS user agent, 440x956 @3x): 15/15 pass — title fits upright; START turns the game sideways (view 956x440, canvas 1912x880); drag moves right in game with zero tacos; FIRE shoots and stops; tapping the rotated pause button opens a pause card that fits with no scroll and RESUME visible; RESUME works; win card shows sideways with no sideways scroll; TITLE turns back upright and fits; no page errors. Normal Chrome portrait keeps `sideways` off and `hintPulse` turn hint; Messenger in real landscape stays normal landscape; a landscape resize mid-run removes sideways. Title fit test (26/26) and desktop checks still pass. Screenshots of intro, hunt, pause and win in sideways mode were rotated upright and checked.

## v2.0.3 changes (released)

- **Visitor analytics:** added the Cloudflare Web Analytics snippet from the Cloudflare dashboard to `index.html` before `</body>`, with the site token. The beacon (`https://static.cloudflareinsights.com/beacon.min.js`) is a cross-origin module script; it reads its config from `document.querySelector('script[data-cf-beacon]')` because `document.currentScript` is null for module scripts. `public/sw.js` ignores cross-origin requests, so caching and offline play are unchanged. No game code changed.
- **Checks:** see the v2.0.3 release notes above; the built page loads the beacon and sends the Cloudflare RUM request, and the game title loads with no page errors.

## v2.1.0 changes (released)

- **Slow-mo finish:** `startFinalSlow(x, y)` sets `finalSlowT`; `update()` runs the world at 0.22 speed while it counts down; `render()` zooms toward the last catch; `spawnConfetti` particles and `addText(..., big)` callouts show the finish. Used on the final catch of normal/Daily/Afterparty/Boss Rush wins (also the second boss).
- **Golden taco:** one per map (`goldenTaco`, placed in `resetWorld`, not in the tutorial). `collectGoldenTaco()` adds `GOLDEN_BONUS` 250, refills the snack timer (or +8 s `taTime` in Time Attack), and the first find sets `goldenFound`, `tittar-golden`, unlocks the GOLDEN outfit and the GOLDEN TACO achievement.
- **Boss Rush:** `bossRush` toggle (`tittar-bossrush`). `startRun`/`resetWorld` spawn only the King Torta (`bossStage` 0, `catchTotal()` 2). `hitTorta` on the King sets `bossStage` 1, `bossPending` and `bossSpawnT = BOSS_SPAWN_DELAY` (1.5 s); `update()` calls `spawnBossTorta()` when it reaches zero. Catching the Pounder sets `bossStage` 2, win timer 1.4 s, slow-mo, BOSS RUSH CLEARED note, BOSS RUSH CHAMP achievement; posts to the world board.
- **Endless Hunt:** `endlessHunt` toggle (`tittar-endless`). Caught Tortas get `respawnT = 1.6` and `respawnTorta(t)` brings them back. `update()` ends the run when the snack timer reaches 0 ("TIME'S UP!", ENDLESS HUNT note, ENDLESS HUNTER achievement). No time bonus, no best time, no world post. Time Attack/Endless also skip hunt achievements.
- **Challenge link:** boot parses `?ch=<seed>&by=<name>&sc=<score>&tm=<centiseconds>` into `challenge`; title shows the `.challenge` banner; START uses the seed (`lastRunSeed`). `finishRun` compares score/time (`challengeWon`) and `renderWin` shows the result. `shareChallenge()` copies or shares `?ch=<lastRunSeed>&by=<lastName>&sc=<score>&tm=<cs>` using the live domain off localhost. Button `#challenge`.
- **TORTA ABUELA:** tenth Torta def (`abuela: true`, frame `#e6b07a`). Reuses `torta3` voice clips with `ABUELA_VOICE` (pitch 0.78, rate 0.88); `voiceSource` picks the nearest live Torta. Throws `Chancla` with `pin: true` from `ABUELA_RANGE` 520 px: `PIN_SPEED` 250, `PIN_LIFE` 2.4, hit sets `chanclaSlowT = PIN_SLOW_TIME` 2.6; drawn as a rolling pin; synthed `sfx.rodilloThrow`. Field guide row added.
- **Afterparty map:** `Stage` adds `'afterparty'`; new layout in `resetWorld` (walls, neon stands, towers, cars, trees) and purple/neon palette in `drawGround`/`drawFestival`; title stage button; `AFTERPARTY_RIFF_BY_STEP` and 206 BPM step length in `updateMetal`; AFTERPARTY ANIMAL achievement; world mode label includes AFTERPARTY.
- **World Top 10:** `scripts/share.mjs` `/api/win` and `/api/leaderboard`, data in `.tools/leaderboard.json`, optional `run` id replaces same-run rows. Client: `submitWorldWin`/`fetchWorldBoard`/`worldBoardHtml`; win card `#world-rank` shows rank; TOP 10 overlay `#world-board` shows world top 10, today's winners and wins/players; `saveScore` resends the same `runId` with the saved initials; Time Attack, Endless and tutorial skip the world post. `public/sw.js` bypasses `/api/` and bumps to `tittar-shell-v8`.
- **Daily missions:** `MISSION_DEFS` (8 missions, 150/200 point rewards); `ensureMissions()` picks 3 deterministic missions per local day, saved in `tittar-missions`; `missionAdd` tracks progress, adds the reward to the score, and finishing all 3 sets `missionWin`, `tittar-campeon` and the DAILY HERO achievement. Shown as chips in `.how .missions`, on the win card, and checked in `finishRun` before bonuses.
- **Outfits/achievements:** 8 outfits (added GOLDEN, CAMPEON) and 16 achievements (added AFTERPARTY ANIMAL, BOSS RUSH CHAMP, ENDLESS HUNTER, GOLDEN TACO, DAILY HERO). `justUnlocked` now compares against the unlock set at run start.
- **Modes exclusive:** Daily Hunt, Torta Rush, Time Attack, Boss Rush and Endless Hunt turn each other off (`saveModeFlags`).
- **Title fit:** rule lines merged/shortened; desktop compact media query now `max-height: 1100px` with tighter hero/title/how/mode sizes; outfit row wraps on phones. Measured 920x604 at 1024x768, fits 1400x900, 1440x900, 1920x1080; phone 956x440, 440x956, 932x430, 390x844 fit.
- **Checks:** 64/64 headless Chrome checks pass (title/desktop fit, world board UI, normal run with golden taco, Abuela pin, missions, slow-mo, world rank, same-run replace, unlocked outfits, Boss Rush, Endless Hunt, challenge link + Afterparty, challenge share copy, phone fit, Messenger sideways, normal portrait); share API curl checks pass; `bun run typecheck` and `bun run build` pass.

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
| v1.5.0 | Dec 22, 2026 | Pause (`P`/`Esc`/⏸) with music/voice/sfx volume sliders and reduce motion; snack power-ups (triple taco, speed, radar ping) and catch shield; combo multiplier, King/Pounder/no-stroke bonuses; Top 10 score table with initials; Daily Hunt medals and history; NIGHTMARE mode and TORTA RUSH; BACKSTAGE map with STAGE walls; TIT-TAR outfits; big phone FIRE button and bigger touch buttons |
| v1.5.1 | Dec 22, 2026 | Shorter title screen descriptions (12 short rule lines and shorter intro); card style unchanged; compact card fits 1024x768 to 1440x900 without scrolling |
| v1.6.0 | Dec 22, 2026 | 4 recorded TIT-TAR clips; Field Guide; Tutorial; LUCHA and MARIACHI outfits; Churros, Salsa and Agua fresca snacks; 2 piñatas per map; TORTA LOCA and TORTA TWINS; Time Attack; Nightmare endless rounds; El Mercado map; 11 achievements; share score card PNG; captions and key rebinding; title screen size unchanged |
| v2.0.0 | Dec 22, 2026 | Phone drag no longer shoots (FIRE button only); iPhone voice fixes (one-at-a-time clip decoding, Audio element fallback, audio rebuild after lock or app switch, 4 TIT-TAR clips re-encoded to 44.1 kHz 64 kbps MP3); service worker cache v4; meta descriptions updated |
| v2.0.1 | Dec 22, 2026 | Phone title screen fits the phone frame in landscape (two columns) and upright (one compact card); short screens scale the card to fit; desktop title card unchanged; service worker cache v5 |
| v2.0.2 | Dec 22, 2026 | Sideways play in portrait-locked in-app browsers (Facebook, Messenger): the game turns 90° when a hunt starts; controls remapped; pause card fits 956x440; service worker cache v6 |
| v2.0.3 | Dec 22, 2026 | Cloudflare Web Analytics script added to index.html for visitor counts in the Cloudflare dashboard; service worker cache v7 |
| v2.1.0 | Dec 22, 2026 | All 10 additions: slow-mo finish, golden taco, Boss Rush, Endless Hunt, challenge links, TORTA ABUELA with rolling pin, Afterparty map, World Top 10 server board, daily missions, GOLDEN/CAMPEON outfits (8 outfits, 16 achievements); title card 920x604; service worker cache v8 |

How to make a new release:
1. Bump the version in `package.json`.
2. Run `bun run typecheck` and `bun run build`.
3. Zip `dist/client` to `.tools/tittar-v<version>.zip`.
4. Commit and push to `main`.
5. `gh release create v<version> .tools/tittar-v<version>.zip -R DCMiner-80/tittar-torta-hunter --target main`.

## Ideas / not done yet

- Possible next steps: more Torta lines, a new enemy, controller support, or weekly missions.
