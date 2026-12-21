"""Re-record the character voice clips in public/audio/voice/.

The game normally plays these mp3 files, so every browser sounds the same.
The files were recorded from Google Chrome on Windows 11 with the voices the
game picks there: Google UK English Male for TIT-TAR and the announcer,
Google US English for the classic Tortas, Google español (pitched down) for
the King Torta, and Google español for the Torta Pounder. The game falls back
to the browser's own speech system only when a file is missing.

Run this script again when a voice line, pitch or rate changes:

    pip install numpy pyaudiowpatch lameenc
    python scripts/record-voices.py

To re-record only some clips, list their ids:

    python scripts/record-voices.py --only tit-low,tit-win

It needs Windows and Google Chrome. Set the default output device volume to
100% and keep the computer quiet (no music, no other game tab) while it runs,
because it records everything the speakers play. The script starts Chrome
off-screen with a temporary profile, speaks every line, records the sound
output (WASAPI loopback) and writes one mp3 per line to public/audio/voice/.
Keep the TORTA_VOICES, KING_VOICE, POUNDER_VOICE, TAUNTS, POUNDER_LINES,
MATING_CALLS, POUNDER_MATING_CALLS, KING_LINE and BARN_LINE values below the
same as in src/main.ts.
"""

import http.server
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import wave

import lameenc
import numpy as np
import pyaudiowpatch as pyaudio

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'public', 'audio', 'voice')
CHROME_CANDIDATES = [
    r'C:\Program Files\Google\Chrome\Application\chrome.exe',
    r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
]
PORT = 8766
SR = 48000
VOICE_MALE = 'Google UK English Male'  # TIT-TAR and the announcer
VOICE_FEMALE = 'Google US English'  # the Tortas
VOICE_LATINA = 'Google español'  # the King Torta and the Torta Pounder
KING_LINE = "Leave Me Alone I'm Starving"
KING_VOICE = (0.5, 0.85)
POUNDER_VOICE = (0.8, 0.95)

# ---------- lines (keep in sync with src/main.ts) ----------
INTRO_LINE = 'The Great TIT-TAR Torta Hunter!'
BARN_LINE = 'AHHHH, my safe space! I am the Great TIT-TAR Torta Hunter!'
TAUNTS = [
    'You Know You Want To Lick My Flaming Hot Cheetos Fingers',
    'Come Get A Taste Of This Torta, TIT-TAR',
    'My Michelada Is Hotter Than Your Tacos',
    'No Cheetos, No Torta, Mi Amor',
    'Catch Me If You Can, Gordito',
    'I Like My Men Like My Cheetos: Flaming Hot',
    'Ay Papi, You Could Never Handle This Torta',
    'Bring Me Snacks And I Will Think About It',
    'These Red Fingers Are Extra Spicy',
    'You Need More Than Tacos For This Torta',
]
POUNDER_LINES = [
    'If You Stopped To See This, You Are A Torta Pounder',
    'Come Here TIT-TAR, I Will Pound You Good',
    'You Want This Torta? Come And Pound It',
    'Hey Torta Pounder, My Eyes Are Up Here',
    'I Pound Harder Than A Michelada Hangover',
    'No Snacks, No Pound Cake, Mi Amor',
    'These Jeans Are Tight, But My Tacos Are Tighter',
    'Keep Staring, Torta Pounder, I Know You Want It',
]
MATING_CALLS = [
    '¡Oink! ¡Oink! ¡Burp! ¡Ay, papi, qué rico tocino!',
    '¡Oink oink! ¡Buurp! ¡Ven a mí, tocinito!',
    '¡Burp! ¡Oink! ¡Ese tocino me pone loca!',
    '¡Oink! ¡Qué rico! ¡Burp! ¡Dame más bacon!',
]
POUNDER_MATING_CALLS = [
    '¡Oink! ¡Oink! ¡Torta Pounder! ¡Ven a mí, tocinito!',
    '¡Oink oink! ¡Burp! ¡Ay, papi, qué rico tocino!',
    '¡Burp! ¡Oye, Torta Pounder! ¡Ese tocino me pone loca!',
    '¡Oink! ¡Qué rico! ¡Burp! ¡Dame más bacon!',
]
# TIT-TAR's own extra lines (pitch, rate), recorded with the UK male voice.
TITAR_LINES = {
    'tit-low': ('I Need A Snack, Fast!', 0.64, 1.05),
    'tit-catch': ('¡Torta Atrapada! ¡Sí!', 0.64, 1.05),
    'tit-stroke': ('¡Ay, Mi Corazón!', 0.58, 0.95),
    'tit-win': ('¡Tortas Cazadas! I Am The Greatest!', 0.62, 1.0),
}
TORTA_VOICES = [(1.28, 1.04), (1.08, 0.96), (1.42, 1.08), (0.95, 0.92), (1.18, 1.0)]


def clip(cid, voice, text, pitch, rate):
    return {'id': cid, 'voice': voice, 'text': text, 'pitch': pitch, 'rate': rate}


def build_sessions():
    sessions = {}
    sessions['main'] = [
        clip('intro', VOICE_MALE, INTRO_LINE, 0.3, 0.85),
        clip('tit-cheetos', VOICE_MALE, '¡Cheetos! ¡Sí!', 0.6, 1.0),
        clip('tit-michelada', VOICE_MALE, '¡Michelada! ¡Órale!', 0.6, 1.0),
        clip('tit-safe', VOICE_MALE, BARN_LINE, 0.7, 0.95),
    ]
    for cid, (text, pitch, rate) in TITAR_LINES.items():
        sessions['main'].append(clip(cid, VOICE_MALE, text, pitch, rate))
    for i, (pitch, rate) in enumerate(TORTA_VOICES):
        n = i + 1
        cs = [clip(f'torta{n}-taunt-{j}', VOICE_FEMALE, t, pitch, rate) for j, t in enumerate(TAUNTS)]
        # Mating calls play a little faster (rate * 1.06), like speakExcited does.
        cs += [clip(f'torta{n}-mating-{j}', VOICE_FEMALE, t, pitch, rate * 1.06) for j, t in enumerate(MATING_CALLS)]
        cs.append(clip(f'torta{n}-aypapi', VOICE_FEMALE, '¡Ay, papi!', pitch, rate))
        cs.append(clip(f'torta{n}-want-both', VOICE_FEMALE, '¡QUIERO CHEETOS Y MICHELADA!', pitch, rate))
        cs.append(clip(f'torta{n}-want-cheetos', VOICE_FEMALE, '¡QUIERO CHEETOS!', pitch, rate))
        cs.append(clip(f'torta{n}-want-michelada', VOICE_FEMALE, '¡QUIERO MICHELADA!', pitch, rate))
        sessions[f'torta{n}'] = cs
    # The King Torta: a deep Latina voice, and she only says one line.
    sessions['king'] = [clip('king-starving', VOICE_LATINA, KING_LINE, KING_VOICE[0], KING_VOICE[1])]
    # The Torta Pounder: her own flirty Latina voice and her own sayings.
    p0, p1 = POUNDER_VOICE
    cs = [clip(f'pounder-taunt-{j}', VOICE_LATINA, t, p0, p1) for j, t in enumerate(POUNDER_LINES)]
    cs += [clip(f'pounder-mating-{j}', VOICE_LATINA, t, p0, p1) for j, t in enumerate(POUNDER_MATING_CALLS)]
    cs.append(clip('pounder-aypapi', VOICE_LATINA, '¡Ay, papi!', p0, p1))
    cs.append(clip('pounder-want-both', VOICE_LATINA, '¡QUIERO CHEETOS Y MICHELADA!', p0, p1))
    cs.append(clip('pounder-want-cheetos', VOICE_LATINA, '¡QUIERO CHEETOS!', p0, p1))
    cs.append(clip('pounder-want-michelada', VOICE_LATINA, '¡QUIERO MICHELADA!', p0, p1))
    sessions['pounder'] = cs
    return sessions


def make_page(clips):
    return (
        '<!doctype html><meta charset="utf-8"><body><pre id="out">start</pre><script>\n'
        'const CLIPS = ' + json.dumps(clips, ensure_ascii=False) + ';\n'
        """const post = (p, b) => fetch('http://127.0.0.1:%d/' + p, {method:'POST', body: b});
let idx = 0;
function allVoices() { return speechSynthesis.getVoices(); }
function pick(name) {
  return allVoices().find(v => v.name === name) || allVoices().find(v => v.name.toLowerCase().indexOf(name.toLowerCase()) >= 0);
}
function next() {
  if (idx >= CLIPS.length) { post('done', 'ok'); return; }
  const c = CLIPS[idx++];
  const u = new SpeechSynthesisUtterance(c.text);
  const v = pick(c.voice);
  if (v) { u.voice = v; u.lang = v.lang; }
  u.pitch = c.pitch; u.rate = c.rate; u.volume = 1;
  let finished = false;
  const go = (ev) => {
    if (finished) return; finished = true;
    post('log', ev + ' ' + c.id + ' voice=' + (v ? v.name : 'none'));
    setTimeout(next, 2500);
  };
  u.onend = () => go('end');
  u.onerror = (e) => go('error:' + e.error);
  post('start', c.id + ' voice=' + (v ? v.name : 'none') + ' pitch=' + c.pitch + ' rate=' + c.rate);
  try { speechSynthesis.speak(u); } catch (e) { go('throw'); }
}
// Google voices can load a few seconds after Chrome starts; wait for the ones we need.
const wait = (tries) => {
  const names = allVoices().map(v => v.name);
  const want = Array.from(new Set(CLIPS.map(c => c.voice)));
  const missing = want.filter(n => !names.some(x => x === n || x.toLowerCase().indexOf(n.toLowerCase()) >= 0));
  if (!missing.length || tries > 200) { post('log', 'voices=' + JSON.stringify(names)); setTimeout(next, 300); }
  else setTimeout(() => wait(tries + 1), 150);
};
wait(0);
</script></body>"""
        % PORT
    )


class Handler(http.server.BaseHTTPRequestHandler):
    page = b''
    log_path = ''

    def log_message(self, *args):
        pass

    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(Handler.page)

    def do_POST(self):
        n = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(n).decode('utf-8', 'replace')
        with open(Handler.log_path, 'a', encoding='utf-8') as f:
            f.write(self.path + ' ' + body + '\n')
        self.send_response(204)
        self.end_headers()


def record_until_stopped(pa, stop, chunks):
    loopback = pa.get_default_wasapi_loopback()
    stream = pa.open(format=pyaudio.paFloat32, channels=2, rate=SR, input=True, input_device_index=loopback['index'], frames_per_buffer=4800)
    try:
        while not stop.is_set():
            data = stream.read(4800, exception_on_overflow=False)
            chunks.append(np.frombuffer(data, dtype=np.float32).reshape(-1, 2).copy())
    finally:
        time.sleep(0.15)
        stream.stop_stream()
        stream.close()


def segment(data):
    """Split the recording into speech regions by silence (gaps under 0.65 s stay inside a clip)."""
    mono = data.mean(axis=1)
    hop = int(SR * 0.02)
    n = len(mono) // hop
    rms = np.sqrt(np.array([np.mean(mono[i * hop:(i + 1) * hop] ** 2) for i in range(n)]))
    threshold = max(0.004, float(np.percentile(rms, 10)) + 0.003)
    regions = []
    start = None
    for i, loud in enumerate(rms > threshold):
        if loud and start is None:
            start = i
        elif not loud and start is not None:
            regions.append([start * hop, i * hop])
            start = None
    if start is not None:
        regions.append([start * hop, n * hop])
    merged = []
    for r in regions:
        if merged and r[0] - merged[-1][1] < 0.65 * SR:
            merged[-1][1] = r[1]
        else:
            merged.append(r)
    return [r for r in merged if r[1] - r[0] > 0.14 * SR]


def run_session(chrome, tmp, pa, name, clips, server_ready):
    page = make_page(clips)
    Handler.page = page.encode('utf-8')
    log_path = os.path.join(tmp, f'log-{name}.txt')
    Handler.log_path = log_path
    open(log_path, 'w').close()
    stop = threading.Event()
    chunks = []
    rec = threading.Thread(target=record_until_stopped, args=(pa, stop, chunks), daemon=True)
    rec.start()
    time.sleep(0.5)
    proc = subprocess.Popen(
        [
            chrome,
            '--user-data-dir=' + os.path.join(tmp, 'chrome-profile'),
            '--no-first-run',
            '--no-default-browser-check',
            '--autoplay-policy=no-user-gesture-required',
            '--window-position=-32000,-32000',
            '--window-size=420,300',
            '--disable-background-timer-throttling',
            '--disable-renderer-backgrounding',
            '--disable-backgrounding-occluded-windows',
            f'--app=http://127.0.0.1:{PORT}/',
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    t0 = time.time()
    done = False
    while time.time() - t0 < 240:
        time.sleep(0.7)
        try:
            if '/done ' in open(log_path, encoding='utf-8').read():
                done = True
                break
        except OSError:
            pass
    time.sleep(0.7)
    stop.set()
    rec.join(timeout=5)
    proc.terminate()
    try:
        proc.wait(timeout=4)
    except Exception:
        proc.kill()
    log = open(log_path, encoding='utf-8').read() if os.path.exists(log_path) else ''
    for line in log.splitlines():
        if line.startswith('/log') and 'voices=' in line:
            print(f'[{name}] {line[:600]}')
        if line.startswith('/start') and 'voice=none' in line:
            print('WARNING, Chrome has no voice', VOICE_MALE, '/', VOICE_FEMALE, '-', line)
    data = np.concatenate(chunks, axis=0) if chunks else np.zeros((0, 2), dtype=np.float32)
    data = np.nan_to_num(data, nan=0.0)
    regions = segment(data)
    print(f'[{name}] done={done} clips={len(clips)} found={len(regions)}')
    if len(regions) != len(clips):
        # Save the raw recording so silence gaps can be fixed by hand.
        raw_path = os.path.join(tmp, f'raw-{name}.wav')
        with wave.open(raw_path, 'wb') as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes((np.clip(data, -1, 1) * 32767).astype('<i2').tobytes())
        print(f'[{name}] kept {raw_path}; fix the gaps or run again')
        return False
    for c, (a, b) in zip(clips, regions):
        pad_a = max(0, a - int(0.04 * SR))
        pad_b = min(len(data), b + int(0.12 * SR))
        seg = np.clip(data[pad_a:pad_b], -1, 1).mean(axis=1)
        fade = int(0.01 * SR)
        if len(seg) > 2 * fade:
            seg[:fade] *= np.linspace(0, 1, fade)
            seg[-fade:] *= np.linspace(1, 0, fade)
        enc = lameenc.Encoder()
        enc.set_bit_rate(64)
        enc.set_in_sample_rate(SR)
        enc.set_channels(1)
        enc.set_quality(5)
        pcm = (seg * 32767).astype('<i2')  # little-endian signed 16-bit mono
        mp3 = enc.encode(pcm.tobytes()) + enc.flush()
        with open(os.path.join(OUT_DIR, c['id'] + '.mp3'), 'wb') as f:
            f.write(mp3)
    return True


def parse_only(argv):
    if '--only' not in argv:
        return None
    i = argv.index('--only')
    if i + 1 >= len(argv):
        sys.exit('--only needs clip ids, for example --only tit-low,tit-win')
    return [x for x in argv[i + 1].split(',') if x]


def main():
    chrome = next((p for p in CHROME_CANDIDATES if os.path.exists(p)), None)
    if not chrome:
        sys.exit('Google Chrome was not found')
    if not sys.platform.startswith('win'):
        sys.exit('This script needs Windows (it records the WASAPI loopback output)')
    os.makedirs(OUT_DIR, exist_ok=True)
    only = parse_only(sys.argv[1:])
    sessions = build_sessions()
    if only:
        all_clips = {c['id']: c for cs in sessions.values() for c in cs}
        missing = [cid for cid in only if cid not in all_clips]
        if missing:
            sys.exit('Unknown clip ids: ' + ', '.join(missing))
        sessions = {'selected': [all_clips[cid] for cid in only]}
    tmp = tempfile.mkdtemp(prefix='tittar-voices-')
    server = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    pa = pyaudio.PyAudio()
    ok = True
    try:
        for name, clips in sessions.items():
            ok = run_session(chrome, tmp, pa, name, clips, True) and ok
    finally:
        server.shutdown()
        pa.terminate()
        shutil.rmtree(tmp, ignore_errors=True)
    total = sum(len(v) for v in sessions.values())
    print(f'Finished: {total} voice files in {OUT_DIR}' if ok else 'Finished with errors; some clips were not written')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
