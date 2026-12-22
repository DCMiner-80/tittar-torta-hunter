# TIT-TAR THE TORTA HUNTER

A top-down 2D taco shooter for the browser. TIT-TAR, shown as his full-body
photo, hunts seven TORTAS (five classic Tortas, the KING TORTA and the TORTA
POUNDER) who hide at a dark heavy metal concert festival. He collects Flamin' Hot
Cheetos and Micheladas, shoots tacos, dodges the moving bacon slices, and
catches all seven Tortas to win.

Created by Developer: Doug Cimini (a.k.a. ~Z3r0~Divisi0n~3rr0r~).

Plain TypeScript and Canvas 2D, bundled with Vite. No extra libraries and no
backend. The game runs fully in the browser and saves progress in `localStorage`:
best score and time (`tittar-best`, `tittar-best-time`), Top 10 scores
(`tittar-scores`), Daily Hunt medals (`tittar-daily`), difficulty and mode
choices, options (`tittar-opts`), unlocks (`tittar-hardwin`) and the TIT-TAR
outfit (`tittar-outfit`).

Pick **Relaxed**, **Normal** or **Hard** on the title screen, or **Nightmare**
after your first Hard win. Turn on **Daily Hunt** for the same map every player
gets that day and earn a gold, silver or bronze medal, or turn on **Torta Rush**
to wake every Torta with a short timer. Pick the **Festival** or **Backstage**
map and an outfit for TIT-TAR as you unlock them. Pause with `P`, set the volume
and reduce motion in the options, chase combos and bonuses, and put your
initials on the local Top 10. On a phone you can add the game to the home
screen, play offline after the first visit, hold the big FIRE button, and a
hint asks you to turn the phone sideways while you play. The shared link shows
a preview card with the game art.

## Run it

You need [Bun](https://bun.sh) (or Node.js with npm).

```sh
bun install
bun run dev        # dev server at http://127.0.0.1:5192
bun run build      # static build in dist/client
bun run typecheck
```

To try the built game locally, run `bun run share` (it serves `dist/client` on
port 8080) or any static web server pointed at `dist/client`. The game loads
its images and sounds with web requests, so serve it over HTTP, do not
open `index.html` as a file.

## Let a friend play (local share, no publishing)

```sh
bun run build
bun run share
```

Serves `dist/client` on port 8080 for every device on your Wi-Fi. The script
prints your local links, for example `http://192.168.1.23:8080`. On Windows,
allow Node.js through the firewall on private networks when it asks. Press
Ctrl+C to stop. If the port is busy: `node scripts/share.mjs --port 8081`.

## Let a friend play from another network (tunnel, no publishing)

```sh
bun run build
bun run friend
```

Serves the game on `127.0.0.1:8080` and opens a Cloudflare tunnel with the
fixed, easy-to-remember link:

**https://dcminer80.dpdns.org**

The first run downloads the tunnel client (`cloudflared`) into `.tools/`. After
a few seconds it prints the link. Send it to your friend. The link is public
while the window stays open and stops working when you press Ctrl+C. On a
Mac, install the client first with `brew install cloudflared`.

If no named tunnel is set up, the script falls back to a free Cloudflare Quick
Tunnel and prints a random link like
`https://something-words.trycloudflare.com`. That random link changes on each
start.

### Fixed link setup (done for this project)

The fixed link uses the free domain `dcminer80.dpdns.org` (DigitalPlat
FreeDomain) with its nameservers delegated to Cloudflare, plus a named
Cloudflare tunnel. The settings are in `scripts/named-tunnel.json` (`hostname`,
`tunnel` name and the tunnel `uuid`). To set it up for another domain:

1. Add the full domain (for example `dcminer80.dpdns.org`; free domain
   services like DigitalPlat do not allow hyphens in names) to a free
   Cloudflare account, choose the Free plan, and copy the two Cloudflare
   nameservers it shows. You can skip the MX, www and root DNS warnings:
   the tunnel adds its own DNS record later.
2. Claim the same name from a free domain service that lets you set your own
   nameservers (for example DigitalPlat FreeDomain,
   https://dash.domain.digitalplat.org) and enter those nameservers there.
3. When Cloudflare shows the domain as Active, run `bun run tunnel:setup`.
   It signs in to Cloudflare in the browser when needed, creates the named
   tunnel, points the domain at it, and saves the tunnel ID in
   `scripts/named-tunnel.json`.
4. `bun run friend` and `bun run friend:stay` now always print and use the
   same fixed link. The random link is used only when no named tunnel is set up.
   Check the setup with `node scripts/tunnel-setup.mjs --check`.

### Keep the tunnel running after you close the app (Windows)

```sh
bun run friend:stay
```

Starts the same server and tunnel as a hidden background process. It keeps
running after Freebuff, the terminal or your editor closes, until you run:

```sh
bun run friend:stop
```

The link is printed when it starts and is saved in `.tools/friend.log`. With
the fixed link the address is the same on every start. It stops if the
computer restarts or the internet drops for a long time. Running `bun run
friend:stay` again while it is up just shows the current link.

## Controls

- Move: `W` `A` `S` `D` or the arrow keys.
- Aim: mouse. Shoot tacos: click or hold `Space`.
- Pause: `P`, `Esc` or the ⏸ button. The pause card has RESUME, RESTART, TITLE
  and the volume and motion options.
- Mute: `M`.
- Full screen: the hunt starts in full screen. Press `F` or the ⛶ button to
  switch it on or off. `Esc` leaves full screen.
- Phone: turn the phone sideways for the full view. Drag anywhere to move;
  TIT-TAR aims and shoots automatically at the nearest snack, or at a Torta
  once he carries both snacks. Hold the big 🌮 FIRE button to shoot at the
  nearest target too. The mute, pause and full screen buttons are bigger on
  touch screens. A banner reminds you to turn the phone sideways while you
  play in portrait.

It runs in any modern browser on Windows or Mac (Chrome, Edge, Firefox,
Safari). No install is needed.

## How to play

- **Intro:** every hunt starts with a short announcer intro. The screen shows
  "THE GREAT TIT-TAR TORTA HUNTER", a fanfare plays, and the browser's speech
  says "The Great TIT-TAR Torta Hunter!" in a deep, slow announcer voice. The
  game waits until the intro ends. Pressing `M` silences it.
- **Snacks:** 12 Cheetos bags and 12 Micheladas are scattered around the map
  and glow in the dark. Touch one or hit it with a taco to collect it (+50).
- **Modes:** on the title screen choose **Relaxed**, **Normal** (default) or
  **Hard** (`DIFFICULTY` in `src/main.ts`). **Nightmare** appears after your
  first win on Hard. The choice is saved in `localStorage` (key `tittar-diff`):

  | Mode | Snack timer | Stroke | King Torta attack | King Torta reach | Bacon slices | Torta speed | Barn timer |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | Relaxed | 20 s | 4 s | 7 s | 112 px | 6 | 0.85x | 40 s |
  | Normal | 14 s | 5 s | 10 s | 132 px | 10 | 1.0x | 30 s |
  | Hard | 10 s | 5 s | 12 s | 150 px | 14 | 1.15x | 24 s |
  | Nightmare (unlocks after a Hard win) | 8 s | 6 s | 14 s | 160 px | 18 | 1.25x | 20 s |

- **Daily Hunt:** the DAILY HUNT button on the title screen starts the same
  map for every player on that day. The layout comes from the local date
  (`todayKey`, `dailySeed`), not from a server. The win card shows the date.
  Finish under 1:20 for 🥇 gold, 1:55 for 🥈 silver or 2:40 for 🥉 bronze
  (`DAILY_MEDALS`). The best daily results are saved in `localStorage` (key
  `tittar-daily`) and listed under the TOP 10 button; the Daily Hunt button
  shows today's medal.
- **Torta Rush:** the ⚡ TORTA RUSH button wakes all seven Tortas at once (they
  start discovered and attack sooner) and halves the snack timer (at least
  5 seconds). Tortas move 15% faster. The choice is saved in `tittar-rush`.
- **Stages:** pick **FESTIVAL** (the open heavy metal festival) or **BACKSTAGE**
  (a second map with dark stage floors, a BACKSTAGE BASH mosh pit and 9 STAGE
  barricade walls that block movement and tacos). The choice is saved in
  `tittar-stage`.
- **Power-ups from snacks:** every snack gives a power-up.
  - Cheetos: a spicy taco that splits into three shots for 8 seconds.
  - Michelada: a speed boost for 5 seconds.
  - Every snack also sends a Torta radar ping for 4 seconds: a pulsing marker
    shows each hidden Torta, even far off screen.
  - Catching a Torta gives a short shield (6 seconds) and a small speed boost.
    The shield blocks the next bad event: a stroke, bacon, a chancla, the King
    Torta's heart attack or the Pounder's charge. Active power-ups show as
    chips above the heart monitor.
- **Combo and bonuses:** catch Tortas within 7 seconds of each other to build
  a combo multiplier (up to x5, so a fifth quick catch is worth 2500). Catching
  the KING TORTA gives +300 and the TORTA POUNDER gives +200. A run with zero
  strokes gives +1000. The win card lists the bonuses.
- **Top 10 scores:** the win card shows the local Top 10 table and asks for
  three initials when your score qualifies. The table and your initials are
  saved in `localStorage` (keys `tittar-scores` and `tittar-name`). The
  🏆 TOP 10 button on the title screen shows the table and the Daily Hunt
  history.
- **Unlockables:** TIT-TAR outfits change the color and glow of his frame:
  CLASSIC (free), NEON (2500 best score), FIESTA (5000 best score) and HEAVY
  METAL (win on Hard). A win on Hard also unlocks NIGHTMARE mode. The game
  shows a message on the win card when you unlock something. The picked outfit
  is saved in `tittar-outfit`.
- **Pause and options:** press `P`, `Esc` or the ⏸ button during a hunt to
  pause. The pause card lets you resume, restart or go back to the title, and
  it has the same options as the ⚙ OPTIONS button on the title screen: volume
  sliders for music, voices and sound effects, and a reduce-motion checkbox
  (less screen shake and flashing). Options are saved in `tittar-opts`.
- **Tortas:** the seven Tortas (five classic Tortas, the KING TORTA and the
  TORTA POUNDER) wander the festival and stay hidden until TIT-TAR gets close.
  Each classic Torta has her own name and color: ROSITA (pink), VERÓNICA
  (green), DORITA (orange), VIOLETA (violet) and CELESTE (cyan). Her color
  shows on her frame, glow, bow, name tag and edge marker. Once seen, a
  portrait marker at the screen edge points to her with the distance. Each
  Torta shows the snacks she wants above her head (bright if TIT-TAR has it,
  dim if he still needs it). Without both snacks she runs from him. She also
  teases him with flirty lines in a speech bubble (`TAUNTS` in `src/main.ts`).
- **Smarter Tortas:** a Torta steps to the side when a taco flies at her (she
  dodges, so aim well or shoot from close range). She picks wander targets with
  a clear path, avoids walking into walls and stays away from the barns. When
  she flees and the way back is blocked, she slides to one side instead of
  running into a wall.
- **Special moves:** each classic Torta (ROSITA, VERÓNICA, DORITA, VIOLETA and
  CELESTE) throws a chancla (sandal) at TIT-TAR when he gets close (within
  430 px, every 4.2 to 6.6 seconds). A chancla slows TIT-TAR for 2.2 seconds
  and blocks his tacos for the first part of it: the screen shows "¡AY, LA
  CHANCLA!" and the Torta shouts "¡TOMA CHANCLA!". You can dodge it, and the
  barn safe space blocks it. The TORTA POUNDER's special move is a charge: when
  TIT-TAR is within 380 px she rushes at him for 0.7 seconds after a "¡CHARGE!"
  warning. If she hits him, TIT-TAR gets pounded for 3 seconds: screen shake,
  the heart monitor jumps to 205 BPM, and "TIT-TAR GOT POUNDED!!!" covers the
  screen. The KING TORTA keeps her massive heart attack. All three moves stop
  during a stroke, while TIT-TAR celebrates in a barn, and on the win screen.
- **Catch a Torta:** hit her with a taco while carrying both snacks (+500).
  Catch all seven to win. Faster hunts give a bigger time bonus. Speaker towers, cars
  and trees block tacos.
- **KING TORTA:** the sixth Torta, a big gold-framed Torta with a crown and a
  deep Latina voice. She only says "Leave Me Alone I'm Starving". If TIT-TAR
  gets close to her (about 132 pixels), she gives him a massive heart attack:
  10 seconds (`KING_STROKE_TIME`) of violent screen shake, a 310 BPM heart
  monitor and "MASSIVE HEART ATTACK!!!" across the screen. He moves slower and
  cannot throw tacos until it ends. After it ends he has a short grace period to
  get away. Keep your distance and shoot her with a taco from far away. She is
  also bigger, slower and easier to hit than the other Tortas.
- **TORTA POUNDER:** the seventh Torta, a curvy Latina in a white crop top and
  tight blue jeans with a bright blue frame and edge marker. She has her own
  flirty Latina voice (`POUNDER_VOICE`, Google español) and her own sayings
  (`POUNDER_LINES`, `POUNDER_MATING_CALLS`). Her signature tease is "If You
  Stopped To See This, You Are A Torta Pounder". She hunts, flees and is caught
  like the other Tortas: bring both snacks and hit her with a taco.
- **Hunt timer:** TIT-TAR must collect a snack or catch a Torta at least every
  14 seconds on Normal (20 on Relaxed, 10 on Hard). If the timer hits zero he
  strokes out: the screen shakes, the heart monitor spikes to 240 BPM with an
  alarm, "TIT-TAR is STROKING OUT!!!" covers the screen, and he cannot throw
  tacos and moves slower until it ends. The timer then resets.
- **Low-timer warning:** during the last 5 seconds before a stroke, a heartbeat
  beeps, the heart monitor flashes red and shows "♥ 150 BPM" with "EAT!", and
  "TIT-TAR IS GETTING HUNGRY!" flashes above the monitor. TIT-TAR also says
  "I Need A Snack, Fast!" once per warning.
- **Stroke count:** every stroke, heart attack, bacon touch and pound adds 1
  to the run's stroke count. The win card shows it, and a run with 0 strokes
  gets the ★ NO STROKE RUN! ★ badge.
- **Moving bacon:** 10 cooked bacon slices on Normal (6 on Relaxed, 14 on Hard; the bacon photo) drift and bounce
  around the festival. They are obstacles: if TIT-TAR touches one, he strokes
  out at once for the full 5 seconds. The slice bounces away and he gets a
  short grace period.
- **Shoot the bacon:** a taco that hits a bacon slice destroys it (+ the
  "¡TOCINO MUERTO!" text and a pop). Every Torta that is not caught yet then
  gets excited for about 3 seconds: she hops, pink hearts fly, pig oinks and
  burps play, and each Torta squeals her mating call (`MATING_CALLS`) in her
  own voice, one after another. Speech lines are queued (`queueVoiceClip`), so a
  character never cuts another character off; a line only starts when the
  previous one has finished. Up to two lines wait at a time, and a stroke or
  mute clears the queue (`cancelSpeech`).
- **Safe space:** THE CL@W OF DE@TH B@RN has a death metal barn in each of the
  four quadrants of the map (one in each corner, off the roads; the roads split
  the map into quadrants). Each barn is solid (black plank walls, red trim,
  spiked roof, red pentagram, blood drips, glowing red windows, red "THE CL@W
  OF DE@TH B@RN" sign, pulsing red glow). Touch a barn and TIT-TAR yells
  "AHHHH, my safe space! I am the Great TIT-TAR Torta Hunter!" in a deep,
  natural male voice (`speakDeep`). He then spins his aim around in circles for
  about 3.5 seconds, the same look he gets when the cursor circles him, while
  hearts and a death-metal power chord play. While the safe space lasts, only
  TIT-TAR's sounds are heard: the hunt band (`metalBus`), the other voices
  (`cancelSpeech`, `queueVoiceClip`) and all other sounds (`worldBus`,
  `setBarnSolo`) are blocked, and they come back when the spin and his line
  end. His snack timer jumps to the barn timer: 30 seconds on Normal, 40 on
  Relaxed and 24 on Hard (`barnLimit`). The same barn can trigger again after
  5 seconds.

## Heavy metal festival

- **Speaker towers:** 12 concert speaker towers stand where houses used to be.
  Each tower is a steel truss frame filled with stacked cabinets (horn and two
  woofers each), a row of hanging line-array speakers on top, and pulsing
  coloured amp lights down the sides. Like cars and trees, they block tacos
  and movement (`drawObstacle`, `kind: 'tower'`).
- **Background:** the whole map is one big heavy metal festival. The central plaza
  is a mosh pit painted with "HEAVY METAL FESTIVAL" curved along the top of the
  circle (so every letter fits inside the pit and stays clear of TIT-TAR at the
  start) and "MOSH PIT" at the bottom, with fans
  throwing the devil horns around it. Across the map there are groups of fans,
  black and red banner poles, pulsing speaker stacks, black and red striped
  tents, and flickering torches. All of it is background art and never blocks
  movement.
- **Music:** during the hunt a synthesised metal band plays (`metalTick`,
  `updateMetal`, `METAL_BPM = 192`): a drum blast beat (kick and snare
  alternating on every 16th note), hi-hat on every 8th note, a crash cymbal at
  the top of each bar, and a distorted two-bar guitar power-chord riff. It
  starts after the intro, stops on the win screen, and `M` mutes it. The band
  plays at medium volume (`METAL_GAIN = 0.14`, twice the first value of 0.07), still
  under the game sound effects. While a Torta, the King Torta or TIT-TAR
  speaks, the band drops to about a third of its volume (`METAL_DUCK = 0.34`)
  and comes back when the line ends (`setMusicTarget`). During the barn safe
  space it goes fully silent.
- **Torta voice fade:** a Torta's voice fades quieter as she gets farther from
  TIT-TAR (`voiceDistanceGain`, about full volume up close and 0.28 at the far
  end of the screen). TIT-TAR's own lines always play at full volume.
- **Win card:** the win screen shows every caught Torta in her own color, the
  score, the run time with a NEW BEST! mark if it is a new best time, the time
  bonus, the run bonuses, best combo, best score, best time, stroke count and
  mode (difficulty, Torta Rush, Backstage, Daily Hunt date), the
  NO STROKE RUN! badge for a clean run, the Daily Hunt medal, unlock
  messages, the initials box for a Top 10 score, the Top 10 table, and three
  buttons: HUNT AGAIN, SHARE MY SCORE and TITLE. Share uses the phone share
  sheet when the browser has one, otherwise it copies the result text to the
  clipboard, and if that is blocked it shows the text in a box to copy by
  hand.
- **Phone install and offline play:** `public/manifest.webmanifest` and the
  icons in `public/icons/` let a phone add the game to the home screen (full
  screen, landscape). `public/sw.js` caches the game shell and build files, so
  after the first visit it opens without the internet. The title screen asks
  phone players to turn the phone sideways (`#rotate-hint`). On touch screens
  the mute, pause and full screen buttons grow to 52 pixels and a big 96-pixel
  🌮 FIRE button appears at the bottom right for shooting without dragging.
- **Title screen music:** while the title card is up, a looping NES-style
  chiptune tune plays (`chipTick`, `updateChip`, `CHIP_BPM = 168`, eight bars).
  It has the Mega Man 2 sound: a 25% pulse-wave lead melody, a 12.5% pulse
  arpeggio on every 16th note, a triangle-wave bass, and noise drums (kick,
  snare, hats, crash). It is set to the same loudness as the hunt music
  (`CHIP_GAIN = 0.0315`, tuned by recording both tunes and matching their
  levels; it stays at that level now that the hunt band is louder) and stops
  as soon as the hunt starts. Browsers block sound
  until the first click or key press, so the tune starts on the first click or
  key on the title screen. `M` mutes it like everything else.

## Voices and sounds

- Speech bubbles are played from recorded audio files in
  `public/audio/voice/` (111 short mp3 clips). They were recorded from Google
  Chrome on Windows 11 with the voices the game picks there: Google UK English
  Male for TIT-TAR and the announcer (`intro`, `tit-cheetos`, `tit-michelada`,
  `tit-safe`), Google US English for the five classic Tortas (`torta1-*` ...
  `torta5-*`), each with her own pitch and rate (`TORTA_VOICES`), Google
  español pitched low for the KING TORTA (`king-starving`, deep Latina voice,
  `KING_VOICE`), and Google español with a fuller, flirty tone for the TORTA
  POUNDER (`pounder-*`, `POUNDER_VOICE`: 8 own taunts, 4 mating calls and her
  wants). Every browser plays these same files, so the voices sound the
  same on Chrome, Edge, Firefox and Safari. Speech pauses while he strokes out
  and when muted (`M`). The King Torta's line still plays during her heart
  attack.
- TIT-TAR has four extra lines for key moments: `tit-low` ("I Need A Snack,
  Fast!"), `tit-catch` ("¡Torta Atrapada! ¡Sí!"), `tit-stroke` ("¡Ay, Mi
  Corazón!") and `tit-win` ("¡Tortas Cazadas! I Am The Greatest!"). They play
  even while the other chatter is paused. **These four clips still need to be
  recorded** (the script and lines are ready; Google's voices did not load in
  Chrome when the other clips were made), so right now they use the browser's
  built-in voice with the same pitch and rate. Run
  `python scripts/record-voices.py --only tit-low,tit-catch,tit-stroke,tit-win`
  when Google voices are available, then rebuild.
- If a voice file is missing, the game falls back to the browser's built-in
  speech system: the Tortas use a female Spanish voice when the computer has
  one and a female English voice otherwise, and TIT-TAR and the announcer use
  a deep male voice (`pickVoice`, `deepUtterance`). Other browsers and
  computers have different built-in voices, so that fallback can sound
  different; the recorded files do not.
- `scripts/record-voices.py` re-records the voice files on Windows with Google
  Chrome (needs Python 3 with `numpy`, `pyaudiowpatch` and `lameenc`). Run it
  when a voice line, pitch or rate changes, then commit the new files in
  `public/audio/voice/`. Use `--only id1,id2` to re-record just a few clips,
  for example `python scripts/record-voices.py --only tit-win`. The script
  waits for Chrome's Google voices to load before it speaks.
- All other sound effects are synthesised with the Web Audio API
  (`tone`, `growl`, `noiseBurst` and `sfx` in `src/main.ts`).
- The excited pig oinks and burps use real recordings in `public/audio/`. If
  they cannot load, the game falls back to its own synth growl sounds.

Sound credits (both CC0 / public domain, from Freesound):

- `public/audio/pig-oink.mp3` — "Angry Pig Oinking" by Jofae
  (https://freesound.org/s/352698)
- `public/audio/burp.mp3` — "Burp.wav" by Pingel
  (https://freesound.org/s/12730)

## Where things are

- `src/main.ts`: the whole game (world generation, input, rules, drawing, HUD,
  voices, sound).
- `src/game.css`: HUD, start card and win card.
- `public/images/`: the game art. `tit-tar.jpg` is TIT-TAR (the full photo is
  drawn as the player sprite, nothing cropped), `torta-1.webp` and
  `torta-2.png` are the classic Tortas, `king-torta.webp` is the KING TORTA,
  `torta-pounder.webp` is the TORTA POUNDER, `cheetos.png` and `michelada.png` are the
  snacks, and `bacon.png` is the bacon obstacle (all with the backgrounds
  removed so they sit cleanly on the dark map).
- `public/audio/`: the pig oink and burp recordings. `public/audio/voice/`
  holds the recorded character speech (mp3, one file per line).
- `public/manifest.webmanifest`, `public/sw.js`, `public/icons/`: phone
  install (name, icons 180/192/512, full screen, landscape) and the service
  worker for offline play.
- `public/images/og-tittar.jpg`: the 1200x630 link-preview card (Open Graph and
  Twitter).
- `index.html`: title, description, link-preview tags, manifest and icons.
- `scripts/share.mjs`, `scripts/friend.mjs`: local network share and Cloudflare
  tunnel. `scripts/tunnel-setup.mjs` and `scripts/named-tunnel.json`: one-time
  setup for the fixed named-tunnel link. `scripts/record-voices.py`: records the
  character voice files from Google Chrome on Windows.

## Releases

Releases are on the GitHub Releases page with a downloadable zip of the built
game (`dist/client`) attached: https://github.com/DCMiner-80/tittar-torta-hunter/releases

Latest release: v1.5.0.

### What is new in v1.5.0

- **Pause and options:** press `P`, `Esc` or the ⏸ button to pause a hunt.
  The pause card has RESUME, RESTART, TITLE, volume sliders for music, voices
  and sound effects, and a reduce-motion checkbox (less screen shake and
  flashing). The same options are on the title screen under ⚙ OPTIONS.
- **Power-ups from snacks:** Cheetos give a spicy taco that splits into three
  shots for 8 seconds. Michelada gives a speed boost. Every snack sends a Torta
  radar ping that shows where hidden Tortas are. Catching a Torta gives a short
  shield that blocks one hit and a small speed boost.
- **Combo and bonuses:** catch Tortas within 7 seconds of each other to build a
  combo up to x5. King Torta +300, Torta Pounder +200, no-stroke run +1000.
- **Top 10 scores:** the win card asks for three initials when your score makes
  the local Top 10. The table is saved on your device and shown on the win card
  and on the 🏆 TOP 10 title button.
- **Daily Hunt medals:** finish under 1:20 for gold, 1:55 for silver or 2:40
  for bronze. Daily results are saved and listed in the TOP 10 card.
- **NIGHTMARE mode and TORTA RUSH:** Nightmare unlocks after your first win on
  Hard (8 second snack timer, faster Tortas, more bacon). Torta Rush wakes all
  seven Tortas at once and halves the snack timer.
- **BACKSTAGE map:** a second map with a dark stage floor, new plaza text and 9
  STAGE barricade walls. Pick FESTIVAL or BACKSTAGE on the title screen.
- **TIT-TAR outfits:** CLASSIC (free), NEON (2500 best score), FIESTA (5000 best
  score) and HEAVY METAL (win on Hard).
- **Phone play:** a big 🌮 FIRE button to hold and shoot, and bigger mute,
  pause and full screen buttons on touch screens.
- The 4 new TIT-TAR lines (`tit-low`, `tit-catch`, `tit-stroke`, `tit-win`)
  still use the browser voice fallback until their clips are recorded.

### Earlier releases

- **v1.4.0:** Relaxed/Normal/Hard difficulty modes, Daily Hunt, chancla and
  Pounder special moves, smarter Tortas, five named colored classic Tortas,
  low-timer warning, the new win card with share, band ducking, voice distance
  fade, phone install with offline play, and the link preview card.
- **v1.3.1:** the plaza lettering "HEAVY METAL FESTIVAL" follows the top curve
  of the mosh pit, so all of it fits inside the circle and can be read, and
  "MOSH PIT" is brighter.
- **v1.3.0:** THE CL@W OF DE@TH B@RN barn in each of the 4 quadrants of the map,
  and the safe-space sound block where only TIT-TAR's sounds are heard.
