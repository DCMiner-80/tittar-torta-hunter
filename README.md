# TIT-TAR THE TORTA HUNTER

A top-down 2D taco shooter for the browser. TIT-TAR, shown as his full-body
photo, hunts ten TORTAS (five classic Tortas, the KING TORTA, the TORTA
POUNDER, the TORTA LOCA, the TORTA TWINS and TORTA ABUELA) who hide at a dark
heavy metal concert festival and its neon Afterparty. He collects snacks, shoots tacos, dodges the moving bacon
slices, and catches all of them to win.

Created by Developer: Doug Cimini (a.k.a. ~Z3r0~Divisi0n~3rr0r~).

Plain TypeScript and Canvas 2D, bundled with Vite. No extra libraries. The game
runs fully in the browser and saves progress in `localStorage`: best score and
time (`tittar-best`, `tittar-best-time`), Top 10 scores (`tittar-scores`),
Daily Hunt medals (`tittar-daily`), daily missions (`tittar-missions`),
difficulty and mode choices (`tittar-diff`, `tittar-rush`, `tittar-timeattack`,
`tittar-bossrush`, `tittar-endless`, `tittar-stage`), options (`tittar-opts`),
unlocks (`tittar-hardwin`, `tittar-backwin`, `tittar-golden`, `tittar-campeon`),
the TIT-TAR outfit (`tittar-outfit`), Nightmare round (`tittar-nmround`) and
achievements (`tittar-ach`). The optional World Top 10 lives on the share
server (`bun run share` or `bun run friend`), not in the browser.

Pick **Relaxed**, **Normal** or **Hard** on the title screen, or **Nightmare**
after your first Hard win. Turn on **Daily Hunt** for the same map every player
gets that day and earn a gold, silver or bronze medal, or turn on **Torta Rush**
to wake every Torta with a short timer. Turn on **⏱ TIME ATTACK** for a
90-second score run, **👑 BOSS RUSH** to fight King Torta and then Torta Pounder,
or **♾ ENDLESS HUNT** to catch respawning Tortas until the snack timer runs
out. Open the **📖 FIELD GUIDE** or **🎓 TUTORIAL**, and pick the **Festival**,
**Backstage**, **El Mercado** or **Afterparty** map. Finish the three **daily
missions** for bonus points and the CAMPEON outfit. Find the hidden **golden
taco** on each map (+250, timer refill and the GOLDEN outfit). Unlock eight
outfits for TIT-TAR (CLASSIC, NEON, FIESTA, HEAVY METAL, LUCHA, MARIACHI,
GOLDEN, CAMPEON). Pause with `P`, set the volume, reduce motion, captions and
keys in the options, chase combos and bonuses, earn achievements, save a share
score card, send a **challenge link**, and put your initials on the local Top
10 and the **World Top 10** (when you play through the share server). On a phone you can add the game to the home
screen, play offline after the first visit, hold the big FIRE button, and the
start card fits the phone screen in both directions. A hint asks you to turn
the phone sideways while you play. In Facebook and Messenger, which keep the
page upright, the game turns sideways by itself when a hunt starts. The shared
link shows a preview card with the game art.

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

The share server also runs the World Top 10: the game posts wins to `/api/win`
and reads `/api/leaderboard`. Rows are saved in `.tools/leaderboard.json` on
this computer (up to 2000 rows), so the world board only works while
`bun run share` or `bun run friend` is running there.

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
- Aim: mouse. Shoot tacos: click or hold `Space` (you can rebind Shoot, Pause,
  Mute and Full screen in ⚙ OPTIONS; `Esc` always pauses).
- Pause: `P`, `Esc` or the ⏸ button. The pause card has RESUME, RESTART, TITLE
  and the volume and motion options.
- Mute: `M`.
- Full screen: the hunt starts in full screen. Press `F` or the ⛶ button to
  switch it on or off. `Esc` leaves full screen.
- Phone: turn the phone sideways for the full view. Drag anywhere to move.
  Dragging never shoots. Hold the big 🌮 FIRE button to shoot automatically at
  the nearest snack, or at a Torta once he carries both snacks. The mute, pause
  and full screen buttons are bigger on touch screens. A banner reminds you to
  turn the phone sideways while you play in portrait. In Facebook and Messenger
  on a phone, which keep the page upright, the game turns sideways by itself
  when a hunt starts; just hold the phone sideways to play.

It runs in any modern browser on Windows or Mac (Chrome, Edge, Firefox,
Safari). No install is needed.

## How to play

- **Intro:** every hunt starts with a short announcer intro. The screen shows
  "THE GREAT TIT-TAR TORTA HUNTER", a fanfare plays, and the browser's speech
  says "The Great TIT-TAR Torta Hunter!" in a deep, slow announcer voice. The
  game waits until the intro ends. Pressing `M` silences it.
- **Snacks:** 12 Cheetos bags, 12 Micheladas, 4 Churros, 4 Salsas and 4 Agua
  frescas are scattered around the map and glow in the dark. Touch one or hit
  it with a taco to collect it (+50). Every map also has two piñatas: hit one
  with a taco and it breaks, gives +100 and drops a free random snack on the
  ground.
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
- **Torta Rush:** the ⚡ TORTA RUSH button wakes all Tortas at once (they
  start discovered and attack sooner) and halves the snack timer (at least
  5 seconds). Tortas move 15% faster. The choice is saved in `tittar-rush`.
- **Time Attack:** the ⏱ TIME ATTACK button turns on a 90-second score run
  (`TIME_ATTACK_TIME`). There is no snack timer and no stroke; caught Tortas
  come back after 2.4 seconds, and the run ends when the clock reaches zero
  ("TIME'S UP!"). It turns off Daily Hunt, Torta Rush, Boss Rush and Endless
  Hunt. Saved in `tittar-timeattack`.
- **Boss Rush:** the 👑 BOSS RUSH button starts a two-round boss fight: only
  the KING TORTA is on the map at first. Catching her calls in the TORTA
  POUNDER after 1.5 seconds (`BOSS_SPAWN_DELAY`). Catch both to win ("BOSS RUSH
  CLEARED!"). Saved in `tittar-bossrush`.
- **Endless Hunt:** the ♾ ENDLESS HUNT button puts all ten Tortas on the map;
  caught Tortas come back after 1.6 seconds. There is no catch goal: the hunt
  ends when the snack timer reaches zero ("TIME'S UP!"). No time bonus or best
  time, and it does not post to the World Top 10. Saved in `tittar-endless`.
- **Mode buttons:** Daily Hunt, Torta Rush, Time Attack, Boss Rush and Endless
  Hunt turn each other off, so only one special mode is on at a time.
- **Daily missions:** three missions are picked for each date from
  `MISSION_DEFS` (for example shoot 30 tacos, catch 5 Tortas, break a piñata)
  and shown as chips in the title rules. Each one pays +150 or +200 points when
  you finish it in a run. Progress is saved for the day in `tittar-missions`.
  Finish all three to unlock the CAMPEON outfit (`tittar-campeon`) and the DAILY
  HERO achievement.
- **Golden taco:** one golden taco hides on each map (not in the tutorial).
  Walk into it for +250 points, a timer refill (or +8 seconds in Time Attack)
  and the first find unlocks the GOLDEN outfit and the GOLDEN TACO achievement
  (`tittar-golden`).
- **Slow-mo finish:** the last catch of a normal hunt plays in slow motion with
  a camera zoom, confetti, big callout texts and the "SLOW-MO FINISH!" banner.
  It reuses the existing synthesised sound effects; there are no new recorded
  voice lines in v2.1.0.
- **Challenge link:** the win card has a ⚔ CHALLENGE A FRIEND button. It copies
  a link like `?ch=123456&by=DOUG&sc=500&tm=12345` (map seed, initials, score
  and time in centiseconds). A friend who opens it sees a challenge banner on
  the title screen, plays the same map seed, and the win card says whether they
  beat the score. The link uses the live domain when the page is not on
  localhost.
- **World Top 10:** when the page is served by `bun run share` or
  `bun run friend`, each normal win posts to `/api/win` under `TIT`, and the win
  card shows `🌍 WORLD TOP 10 RANK #n!`. Saving initials sends the same run
  again and replaces that run's row instead of adding a second one. The 🏆 TOP
  10 card shows the World Top 10, today's winners, and total wins and players
  from `/api/leaderboard`. Time Attack, Endless Hunt and the tutorial do not
  post. Without the share server the world section shows off and the local Top
  10 still works.
- **Nightmare rounds:** after a Nightmare win, the win card has a NEXT ROUND ▶
  button. Every round adds one more classic Torta and shortens the snack timer
  by 1 second (at least 4), with no end. The round is saved in
  `tittar-nmround` and resets to 1 when you pick another difficulty.
- **Stages:** pick **FESTIVAL** (the open heavy metal festival), **BACKSTAGE**
  (dark stage floors, a BACKSTAGE BASH mosh pit and 9 STAGE barricade walls),
  **EL MERCADO** (a warm market map with 9 ANTOJITOS snack stands, more stands
  and fewer towers, cars and trees) or **AFTERPARTY** (a purple and neon
  afterparty with glowing lanes, neon bar stands, walls, towers, cars and
  trees; the band plays a second riff at 206 BPM). Walls and stands block
  movement and tacos. The choice is saved in `tittar-stage`.
- **Power-ups from snacks:** every snack gives a power-up.
  - Cheetos: a spicy taco that splits into three shots for 8 seconds.
  - Michelada: a speed boost for 5 seconds.
  - Churros: freezes every Torta in place for 3 seconds.
  - Salsa: makes tacos wide for 6 seconds (1.75x hit radius).
  - Agua fresca: adds 5 seconds above the full hunt timer (or 5 seconds to the
    Time Attack clock).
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
  🏆 TOP 10 button on the title screen shows the table, the Daily Hunt
  history, and (when the share server is on) the World Top 10, today's winners
  and total wins and players.
- **Unlockables:** TIT-TAR outfits change the color and glow of his frame:
  CLASSIC (free), NEON (2500 best score), FIESTA (5000 best score), HEAVY
  METAL (win on Hard), LUCHA (win a gold Daily Hunt medal), MARIACHI (win on
  Backstage, saved in `tittar-backwin`), GOLDEN (find the hidden golden taco,
  `tittar-golden`) and CAMPEON (finish all 3 daily missions in one day,
  `tittar-campeon`). A win on Hard also unlocks NIGHTMARE
  mode. The game shows a message on the win card when you unlock something. The
  picked outfit is saved in `tittar-outfit`.
- **Pause and options:** press `P`, `Esc` or the ⏸ button during a hunt to
  pause. The pause card lets you resume, restart or go back to the title, and
  it has the same options as the ⚙ OPTIONS button on the title screen: volume
  sliders for music, voices and sound effects, and a reduce-motion checkbox
  (less screen shake and flashing), captions (show spoken lines as text in the
  bar at the bottom) and key rebinding for Shoot, Pause, Mute and Full screen.
  Options are saved in `tittar-opts`.
- **Field Guide:** the 📖 FIELD GUIDE button on the title screen lists the Torta
  types (classic, King, Pounder, Loca, Twins, Abuela) and all nine snack and
  power-up rows, including the piñata and the golden taco.
- **Tutorial:** the 🎓 TUTORIAL button starts a calm practice run with four
  steps: move, shoot a snack, grab both snacks, catch the Torta. Press the
  SKIP (X) button, `X` or `Esc` to leave, or finish the catch to go back to the
  title.
- **Achievements:** 16 achievements are saved in `tittar-ach` and shown on the
  win card (NEW ACHIEVEMENTS) and on the 🏆 TOP 10 card: First Catch, Clean
  Heart, Combo Master, Speed Demon, Lightning Hunt, Board Crasher, All Rounds,
  Golden Day, Nightmare Cleared, Market Run, Backstage Pass, Afterparty
  Animal, Boss Rush Champ, Endless Hunter, Golden Taco and Daily Hero.
- **Tortas:** ten Tortas wander the map and stay hidden until TIT-TAR gets
  close: the five classic Tortas, the KING TORTA, the TORTA POUNDER, the TORTA
  LOCA, the TORTA TWINS and TORTA ABUELA.
  Each classic Torta has her own name and color: ROSITA (pink), VERÓNICA
  (green), DORITA (orange), VIOLETA (violet) and CELESTE (cyan). Her color
  shows on her frame, glow, bow, name tag and edge marker. Once seen, a
  portrait marker at the screen edge points to her with the distance. Each
  Torta shows the snacks she wants above her head (bright if TIT-TAR has it,
  dim if he still needs it). Without both snacks she runs from him. She also
  teases him with flirty lines in a speech bubble (`TAUNTS` in `src/main.ts`).
  The TORTA LOCA (orange-red frame) runs away when TIT-TAR is within 380 px,
  even when he carries both snacks: corner her and shoot. The TORTA TWINS (lime
  frame) splits into two small TWIN Tortas on the first taco hit; catch both of
  them to finish.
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
  Catch every Torta on the map to win (two after the Twins split). Faster hunts
  give a bigger time bonus. Speaker towers, cars and trees block tacos.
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
- **TORTA ABUELA:** the tenth Torta, a sweet abuela with a tan frame. She
  throws a heavy rolling pin from up to 520 px away (`ABUELA_RANGE`, speed 250,
  2.4 s life). A pin hit slows TIT-TAR for 2.6 seconds and blocks his tacos
  ("¡RODILLAZO!"). Her voice reuses the `torta3` clips at a lower pitch and
  slower rate (`ABUELA_VOICE`, 0.78 pitch, 0.88 rate), so there are no new
  voice recordings.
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
  messages, new achievements, daily missions done, world rank, challenge
  result, the initials box for a Top 10 score, the Top 10 table, and buttons:
  HUNT AGAIN, SAVE SCORE CARD, SHARE MY SCORE, ⚔ CHALLENGE A FRIEND and TITLE.
  SAVE SCORE CARD downloads a 1200x630 PNG picture of the result card. Share
  uses the phone share sheet when the browser has one, otherwise it copies the
  result text to the clipboard, and if that is blocked it shows the text in a
  box to copy by hand. After a Nightmare win the card also has NEXT ROUND ▶.
- **Phone install and offline play:** `public/manifest.webmanifest` and the
  icons in `public/icons/` let a phone add the game to the home screen (full
  screen, landscape). `public/sw.js` caches the game shell and build files, so
  after the first visit it opens without the internet. The title screen asks
  phone players to turn the phone sideways (`#rotate-hint`). On touch screens
  the mute, pause and full screen buttons grow to 52 pixels and a big 96-pixel
  🌮 FIRE button appears at the bottom right; hold it to shoot at the nearest
  snack or Torta. Dragging to move never shoots.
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
  `public/audio/voice/` (115 short mp3 clips). The 111 original clips were recorded from Google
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
- TIT-TAR has four extra lines for key moments, now recorded in
  `public/audio/voice/`: `tit-low.mp3` ("I Need A Snack, Fast!"),
  `tit-catch.mp3` ("¡Torta Atrapada! ¡Sí!"), `tit-stroke.mp3` ("¡Ay, Mi
  Corazón!") and `tit-win.mp3` ("¡Tortas Cazadas! I Am The Greatest!"). They
  play even while the other chatter is paused. Google's voices did not load in
  Chrome for these four, so they were made with the Microsoft Edge neural voice
  `en-GB-OliverNeural` through `edge-tts`, pitched down (pitch -25 to -34 Hz) to
  sound like TIT-TAR. They were re-encoded to 44.1 kHz mono 64 kbps MP3, the same
  format as the other 111 clips, so Safari and Chrome on iPhone decode all 115
  clips alike.
  If a clip is missing, the browser voice fallback still works. To record them
  again on Chrome when Google voices load, run
  `python scripts/record-voices.py --only tit-low,tit-catch,tit-stroke,tit-win`
  and rebuild.
- If a voice file is missing, the game falls back to the browser's built-in
  speech system: the Tortas use a female Spanish voice when the computer has
  one and a female English voice otherwise, and TIT-TAR and the announcer use
  a deep male voice (`pickVoice`, `deepUtterance`). Other browsers and
  computers have different built-in voices, so that fallback can sound
  different; the recorded files do not.
- **Phone voice fixes:** iPhone browsers, such as Safari and Chrome (Chrome on
  iPhone runs on Apple's WebKit engine, the same engine as Safari), can fail or
  crash when many clips decode at once, so the game decodes voice clips one at
  a time and moves the
  line it needs next to the front of the queue. If Web Audio cannot decode a
  clip, the game plays the mp3 in an Audio element instead. If the phone locks
  or you switch apps, the game starts a fresh audio context on the next tap,
  and a safety timer frees a voice line if its end event is lost.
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
- `scripts/share.mjs`, `scripts/friend.mjs`: local network share, World Top 10
  API (`/api/win`, `/api/leaderboard`, data in `.tools/leaderboard.json`) and
  Cloudflare tunnel. `scripts/tunnel-setup.mjs` and `scripts/named-tunnel.json`: one-time
  setup for the fixed named-tunnel link. `scripts/record-voices.py`: records the
  character voice files from Google Chrome on Windows.

## Releases

Releases are on the GitHub Releases page with a downloadable zip of the built
game (`dist/client`) attached: https://github.com/DCMiner-80/tittar-torta-hunter/releases

Latest release: v2.1.0.

### What is new in v2.1.0

This release also includes all the v2.0.3, v2.0.2, v2.0.1, v2.0.0 and v1.6.0 features listed below.

- **Slow-mo finish:** the last catch of a normal hunt runs in slow motion with
  a camera zoom, confetti and big callout texts. Reuses the existing synth
  sound effects; no new recorded voice lines.
- **Golden taco:** one hidden golden taco per map gives +250, refills the snack
  timer (or +8 s in Time Attack), and the first find unlocks the GOLDEN outfit
  and the GOLDEN TACO achievement.
- **TORTA ABUELA:** the tenth Torta (tan frame). She throws a heavy rolling pin
  from up to 520 px, which slows TIT-TAR for 2.6 seconds and blocks his tacos.
  Her voice reuses the `torta3` clips at pitch 0.78 and rate 0.88; there are no
  new recordings.
- **Boss Rush:** 👑 BOSS RUSH mode starts with only King Torta; catching her
  brings in Torta Pounder after 1.5 seconds. Catch both to win ("BOSS RUSH
  CLEARED!") and earn the BOSS RUSH CHAMP achievement.
- **Endless Hunt:** ♾ ENDLESS HUNT puts all ten Tortas on the map; caught
  Tortas respawn after 1.6 seconds. The hunt ends when the snack timer hits zero
  ("TIME'S UP!"), with no time bonus, best time or world post, and the ENDLESS
  HUNTER achievement.
- **Afterparty map:** a fourth stage with purple and neon art, walls, stands,
  towers, cars, trees and a neon dance floor, with its own metal riff at
  206 BPM; AFTERPARTY ANIMAL achievement.
- **Daily missions:** three missions per local day, saved in
  `tittar-missions`, paying +150 or +200 points each. All three unlock the
  CAMPEON outfit (`tittar-campeon`) and the DAILY HERO achievement.
- **Challenge links:** `?ch=<seed>&by=<initials>&sc=<score>&tm=<centiseconds>`
  opens the same map with a challenge banner and a beat-the-score check on the
  win card. The win card has a CHALLENGE A FRIEND button that copies your own
  challenge link.
- **World Top 10:** the share server has `/api/win` and `/api/leaderboard`
  (saved in `.tools/leaderboard.json`). Normal wins post to the world board, the
  win card shows the world rank, saving initials replaces the same run's row,
  and the TOP 10 card shows the world top 10, today's winners, wins and players.
- **Outfits and achievements:** 8 outfits (added GOLDEN and CAMPEON) and 16
  achievements (added AFTERPARTY ANIMAL, BOSS RUSH CHAMP, ENDLESS HUNTER,
  GOLDEN TACO and DAILY HERO).
- **Title card fit:** desktop compact card is 920 px wide and 604 px tall and
  fits 1024x768, 1400x900, 1440x900 and 1920x1080 without scrolling (the compact
  layout now applies up to 1100 px tall). Phone portrait and landscape cards
  still fit, including 390x844 with the outfit row wrapping.
- `public/sw.js` cache bumped to `tittar-shell-v8`. Cloudflare Web Analytics
  from v2.0.3 stays.
- Checks: `bun run typecheck` and `bun run build` pass. Headless Chrome checks
  for the new features and regressions: 64/64 pass, no page errors (Cloudflare
  RUM CORS noise from the local port is ignored). Share server API tested with
  curl. Not tested on a real iPhone or inside Facebook/Messenger.

### What is new in v2.0.3

This release also includes all the v2.0.2, v2.0.1, v2.0.0 and v1.6.0 features listed below.

- **Visitor counts:** the page now loads the Cloudflare Web Analytics script
  (`index.html`). The Cloudflare Web Analytics dashboard for
  https://dcminer80.dpdns.org shows visits, unique visitors, countries, devices
  and referrers. It does not collect names and does not count START THE HUNT
  taps. Service worker cache: `tittar-shell-v7`.

### What is new in v2.0.2

This release also includes all the v2.0.1, v2.0.0 and v1.6.0 features listed below.

- **Facebook and Messenger play:** the in-app browser in Facebook and Messenger
  on a phone keeps the page upright, so the screen would not turn to landscape.
  When a hunt starts there, the game now turns sideways by itself and fills the
  phone when you hold it sideways. A short hint reminds you to turn the phone.
  The pause card fits the turned screen with RESUME in view, and the win card
  scrolls in the same turned view. Safari, Chrome and desktop are unchanged.
  Service worker cache: `tittar-shell-v6`.

### What is new in v2.0.1

This release also includes all the v2.0.0 and v1.6.0 features listed below.

- **Phone title screen:** the start card now fits inside the phone screen. In
  landscape it uses two columns (start card on the left, rules on the right).
  Upright it is one compact card with the rules in two columns. No scrolling is
  needed to reach START THE HUNT, the modes, outfits or tools. Small screens or
  short browser windows scale the card to fit. The desktop title card is
  unchanged. Service worker cache: `tittar-shell-v5`.

### What is new in v2.0.0

This release also includes all the v1.6.0 features listed below.

- **Phone FIRE button:** dragging on the screen only moves TIT-TAR. He shoots
  on a phone only while the 🌮 FIRE button is held.
- **iPhone voices:** voice clips decode one at a time (iPhone browsers such as
  Safari and Chrome can fail or crash when 115 clips decode at once). If a clip
  cannot decode, it plays in an
  Audio element. The audio system restarts after the phone locks or another app
  takes over. The 4 TIT-TAR clips are re-encoded to the same MP3 format as the
  other 111 clips. Service worker cache: `tittar-shell-v4`.

### What is new in v1.6.0

The title screen size and style are unchanged (compact card 626 px, smaller
than v1.5.1).

- **4 recorded TIT-TAR voice clips:** `tit-low.mp3`, `tit-catch.mp3`,
  `tit-stroke.mp3`, `tit-win.mp3` (`en-GB-OliverNeural` via `edge-tts`, pitched
  down). 115 clips in total.
- **Field Guide:** a title button that lists the 5 Torta types and all snacks and
  power-ups.
- **Tutorial:** a calm 4-step practice run (move, shoot a snack, grab both
  snacks, catch the Torta) with a skip button.
- **Two new outfits:** LUCHA (gold Daily Hunt medal) and MARIACHI (win on
  Backstage).
- **Three new snacks:** Churros (freeze 3 s), Salsa (wide tacos 6 s) and Agua
  fresca (+5 s above the full timer or +5 s Time Attack).
- **Piñatas:** two per map; a taco hit breaks one for +100 and a free snack.
- **TORTA LOCA and TORTA TWINS:** a Torta who runs from TIT-TAR even when he
  has both snacks, and a Torta who splits into two small TWINs on the first
  taco hit.
- **Time Attack:** a 90-second score run with respawning Tortas.
- **Nightmare endless rounds:** NEXT ROUND ▶ after each Nightmare win, one more
  classic Torta and one second less on the snack timer per round.
- **El Mercado map:** a third stage with 9 ANTOJITOS snack stands.
- **Achievements:** 11 achievements on the win card and the TOP 10 card.
- **Share score card:** SAVE SCORE CARD downloads a 1200x630 PNG of the result.
- **Options:** captions bar and key rebinding for Shoot, Pause, Mute and Full
  screen; the title rules show the new keys.

### What is new in v1.5.1

- **Shorter title screen:** the rule lines and the intro line on the title
  screen are shorter, so the card is 638 px tall instead of 770 px where the
  compact layout applies (from 1024x768 up to 1440x900 fits without scrolling).
  The look of the card is the same as v1.5.0 (big photos, title and text).

### Earlier releases

- **v1.5.0:** pause (`P`, `Esc` or ⏸) with music, voice and sound-effect volume
  sliders and reduce motion; snack power-ups (spicy triple taco, speed boost,
  Torta radar ping) and a catch shield; combos with King, Pounder and no-stroke
  bonuses; a local Top 10 score table with initials; Daily Hunt medals and
  history; NIGHTMARE mode and TORTA RUSH; the BACKSTAGE map with STAGE
  barricade walls; TIT-TAR outfits unlocked by score and by a Hard win; and a
  big phone FIRE button with larger touch buttons. At that time the 4 new
  TIT-TAR lines used the browser voice fallback; their clips were recorded in
  v1.6.0.
- **v1.4.0:** Relaxed/Normal/Hard difficulty modes, Daily Hunt, chancla and
  Pounder special moves, smarter Tortas, five named colored classic Tortas,
  low-timer warning, the new win card with share, band ducking, voice distance
  fade, phone install with offline play, and the link preview card.
- **v1.3.1:** the plaza lettering "HEAVY METAL FESTIVAL" follows the top curve
  of the mosh pit, so all of it fits inside the circle and can be read, and
  "MOSH PIT" is brighter.
- **v1.3.0:** THE CL@W OF DE@TH B@RN barn in each of the 4 quadrants of the map,
  and the safe-space sound block where only TIT-TAR's sounds are heard.
