# TIT-TAR the TORTAS HUNTER

A top-down 2D taco shooter for the browser. TIT-TAR, shown as his full-body
photo, hunts five TORTAS who hide in a dark barrio. He must find the Flamin'
Hot Cheetos and the Micheladas, shoot them with tacos to grab them, then shoot
each TORTA with a taco (while he carries one Cheetos and one Michelada) to win
  her over. Catch all five Tortas to win. A Torta runs away if TIT-TAR comes
close without snacks, and she teases him with flirty lines in a speech bubble
(the lines are in `TAUNTS` in `src/main.ts`). Speech bubbles are read out loud
by the browser's built-in voices: each Torta has her own voice (pitch and
rate in `TORTA_VOICES`) and uses a female Spanish voice when the computer has
one, so she sounds Latina. If the computer has no Spanish voice, she uses a
female English voice. Newer natural/online voices are picked before the old
desktop voices (see `pickVoice`). TIT-TAR and the announcer use a deep male
voice. Speech pauses while he strokes out and when muted (`M`).

Plain TypeScript and Canvas 2D, bundled with Vite. No extra libraries.

## Run it

```sh
bun install
bun run dev       # starts the local helper, Vite and the Worker at http://127.0.0.1:5192
bun run build     # dist/client and dist/worker/index.js
bun run typecheck
```

## Let a friend play from another network (tunnel, no publishing)

```sh
bun run build
bun run friend
```

This serves the game on `127.0.0.1:8080` and opens a free Cloudflare Quick
Tunnel. The first run downloads the tunnel client (`cloudflared`) into
`.tools/`. After a few seconds it prints a public link like
`https://something-words.trycloudflare.com`. Send that link to your friend.
The link is public while the window stays open, and it stops working when you
press Ctrl+C. Each run gives a new link. On a Mac, install the client first
with `brew install cloudflared`.

## Let a friend play on your Wi-Fi (no publishing)

```sh
bun run build
bun run share   # serves dist/client on port 8080 for every device on your network
```

The script prints your local links, for example `http://192.168.1.23:8080`. Send
that link to your friend. Their computer or phone must be on the same Wi-Fi or
router. On Windows, allow Node.js through the firewall on private networks when
it asks. Keep the terminal open while they play, and press Ctrl+C to stop. If
the port is busy, use `node scripts/share.mjs --port 8081`.

## Controls

- Move: `W` `A` `S` `D` or the arrow keys.
- Aim: mouse. Shoot tacos: click or hold `Space`.
- Mute: `M`.
- Full screen: the hunt starts in full screen. Press `F` or the ⛶ button to
  switch it on or off. `Esc` leaves full screen.
- Phone: drag anywhere to move. TIT-TAR aims and shoots automatically at the
  nearest snack, or at a Torta once he carries both snacks.

It runs in any modern browser on Windows or Mac (Chrome, Edge, Firefox,
Safari). No install is needed.

## How to play

- Intro: every hunt starts with an announcer intro (about 3 seconds). The
  screen shows "THE GREAT TIT-TAR TORTA HUNTER", a fanfare plays, and the
  browser's built-in speech says "The Great TIT-TAR Torta Hunter!" in a deep
  voice. The game waits until the intro ends. Pressing `M` (mute) silences it.
- Cheetos bags and Michelada cups are scattered around the map and glow in the
  dark. A taco hit collects one (+50). Houses, cars and trees block tacos.
- The five Tortas wander the barrio and stay hidden until TIT-TAR gets close.
  Once seen, a portrait marker at the screen edge points to them with the
  distance, and she calls out a taunt line in a speech bubble.
- A Torta shows the snacks she wants above her head: bright if TIT-TAR has it,
  dim if he still needs it. Without both snacks she runs from him.
- Hit a Torta with a taco while carrying both snacks: she is caught (+500).
  Catch all five to finish. Faster hunts give a bigger time bonus.
- Moving bacon: 10 cooked bacon slices drift and bounce around the barrio.
  They are obstacles: if TIT-TAR touches one, he strokes out at once for the
  full 5 seconds, then the slice bounces away and he gets a short grace period.
  You can shoot a slice with a taco to destroy it. When a slice is destroyed,
  all Tortas get excited for a few seconds: they hop, hearts fly, pig grunts
  and burps play (`sfx.excited`), and each Torta squeals her mating call
  (`MATING_CALLS`) in her own voice. The oinks and burps are real recordings
  (`public/audio/pig-oink.mp3`, `public/audio/burp.mp3`); if they cannot load,
  the game makes the sounds with its own synth fallback.

Sound credits (both CC0 / public domain, from Freesound):

- `pig-oink.mp3` — "Angry Pig Oinking" by Jofae (freesound.org/s/352698)
- `burp.mp3` — "Burp.wav" by Pingel (freesound.org/s/12730)
- Hunt timer (heart monitor at the bottom): TIT-TAR must collect a snack or
  catch a Torta at least every 14 seconds. If the timer hits zero he strokes
  out for 5 seconds: the screen shakes, the heart monitor spikes to 240 BPM
  with an alarm, "TIT-TAR is STROKING OUT!!!" covers the screen, and he
  cannot throw tacos and moves slower until it ends. The timer then resets.
- Best score is saved in the browser (`localStorage`, key `tittar-best`).

## Where things are

- `src/main.ts`: the whole game (world generation, input, rules, drawing, HUD,
  synthesised sound).
- `src/game.css`: HUD, start card and win card.
- `public/images/`: the game art. `tit-tar.jpg` is TIT-TAR (the full photo is
  drawn as the player sprite, nothing cropped), `torta-1.webp` and
  `torta-2.png` are the Tortas, `cheetos.png` and `michelada.png` are the
  snacks (backgrounds removed so they sit cleanly on the dark map).
- `index.html`: title, description, theme color and favicon.

The folder also still holds the earlier jet game modules (`src/engine`,
`src/render`, `src/assets`, `src/audio`, `src/net`, `src/ui`, `src/sdk`,
`src/worker`), its scripts and its tests. The new game does not import them.
The Worker and `deploy.json` stay as they are so `bun run build` keeps
producing the deploy layout.
