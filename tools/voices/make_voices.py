"""Makes the sound files of every spoken line, in the three voices.

    python tools/voices/make_voices.py [--cache DIR] [--only ID ...]

Reads data/script.json and writes audio/<voice>/<id>.mp3 plus audio/voices.json (the length
of every file, which the app uses to plan the talking, and a fingerprint of it). Lines whose text
hasn't changed are taken from the cache (Google's answers, kept as they came) instead of being asked
for again.

The voices come from Google Cloud Text-to-Speech (Chirp 3 HD voices, French from France, speed
0.9). It needs an API key restricted to the Text-to-Speech API: either saved as a network secret
for texttospeech.googleapis.com (header X-Goog-Api-Key) in the cloud environment that runs this,
or in the environment variable GOOGLE_TTS_API_KEY. The key is never written to the repository.
Also needs: pip install -r tools/voices/requirements.txt, curl and ffmpeg.

The three voices (SPEC.md, section 5.2):
  naturelle  Google voice Leda, no effect
  souris     Leda, pitch and voice size raised 6 semitones, tempo x1.08
  robot      Google voice Rasalgethi, melody flattened to one note at 130 Hz, half
             ring-modulated at 30 Hz, short echo, brighter; droid chirps: a hello before the
             introduction (fx-in), « bip-bip » at the start of each corner (z*-where-*), a happy
             trill before praise (enc-*), a little fanfare before the bravo (end-*)
Every voice is brought to the same loudness (-16 LUFS over all its lines); the chirps sit a
little under the voice (-21 LUFS).
"""
import argparse
import base64
import hashlib
import io
import json
import os
import re
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]
RATE = 24000
SPEED = 0.9
TARGET_LUFS = -16.0
CHIRP_LUFS = -21.0
VOICES = ["naturelle", "souris", "robot"]
GOOGLE_VOICE = {"naturelle": "Leda", "souris": "Leda", "robot": "Rasalgethi"}
ENGINE = "google-chirp3-hd/0.9"  # part of the cache key
URL = "https://texttospeech.googleapis.com/v1/text:synthesize"
PAUSE_MS = 550  # between the parts of a line written "Trois… deux… un…"
LONGEST_PAUSE = 0.45  # seconds: Google pauses up to about 1.3 s between sentences; the app plans its own pauses
CACHE = ROOT / "tools/voices/.cache"


def trim(x, threshold=0.01):
    loud = np.where(np.abs(x) > threshold)[0]
    if not len(loud):
        return x
    x = x[max(loud[0] - 240, 0) : loud[-1] + 720].copy()
    fade = min(240, len(x) // 4)
    x[:fade] *= np.linspace(0, 1, fade)
    x[-fade:] *= np.linspace(1, 0, fade)
    return x


def silence(ms):
    return np.zeros(int(RATE * ms / 1000), dtype=np.float32)


def ffmpeg_filter(x, chain, ring_hz=None):
    """Runs a mono float signal through an ffmpeg filter chain and returns the result."""
    with tempfile.TemporaryDirectory() as tmp:
        src, dst = Path(tmp) / "in.wav", Path(tmp) / "out.wav"
        sf.write(src, x, RATE, subtype="FLOAT")
        cmd = ["ffmpeg", "-loglevel", "error", "-y", "-i", str(src)]
        if ring_hz:
            cmd += ["-f", "lavfi", "-t", "120", "-i", f"sine=frequency={ring_hz}:sample_rate={RATE}"]
            cmd += ["-filter_complex", chain, "-map", "[out]"]
        else:
            cmd += ["-af", chain]
        cmd += ["-ac", "1", "-ar", str(RATE), "-c:a", "pcm_f32le", str(dst)]
        subprocess.run(cmd, check=True)
        y, _ = sf.read(dst, dtype="float32")
    return y


# ---------- effects ----------


def souris(x, semitones=6):
    factor = 2 ** (semitones / 12)
    return ffmpeg_filter(x, f"asetrate={RATE}*{factor:.4f},aresample={RATE},atempo={1.08 / factor:.4f}")


def monotone(x, hz=130):
    """Melody flattened to one note (Praat "Change gender", resonances unchanged)."""
    import parselmouth
    from parselmouth.praat import call

    sound = parselmouth.Sound(np.concatenate([x, silence(60)]).astype(np.float64), sampling_frequency=RATE)
    result = call(sound, "Change gender", 75, 600, 1.0, hz, 0.0, 1.0)
    return call(result, "Resample", RATE, 50).values[0].astype(np.float32)


ROBOT_CHAIN = (
    "[0:a]asplit[dry][wet];[wet][1:a]amultiply[ring];"
    "[dry][ring]amix=inputs=2:weights=0.55 0.45:normalize=0,"
    "aecho=0.8:0.6:6:0.3,treble=g=4:f=3000[out]"
)


def robot(x):
    return ffmpeg_filter(monotone(x), ROBOT_CHAIN, ring_hz=30)


EFFECTS = {"naturelle": lambda x: x, "souris": souris, "robot": robot}

# ---------- the robot's droid chirps (made here, not recorded) ----------


def tone(f0, f1, ms, vib_rate=0.0, vib_depth=0.0):
    n = int(RATE * ms / 1000)
    t = np.arange(n) / RATE
    f = f0 * (f1 / f0) ** (t / (ms / 1000))
    if vib_rate:
        f = f * (1 + vib_depth * np.sin(2 * np.pi * vib_rate * t))
    phase = 2 * np.pi * np.cumsum(f) / RATE
    y = np.sin(phase) + 0.2 * np.sin(2 * phase)
    return (y * np.minimum(1, np.minimum(t / 0.008, (t[-1] - t) / 0.025))).astype(np.float32)


def phrase(parts):
    return np.concatenate([tone(*p) if isinstance(p, tuple) else silence(p) for p in parts] + [silence(120)])


CHIRPS = {
    "hello": phrase([(1500, 1500, 60), 35, (1100, 2200, 120), 25, (2000, 2000, 170, 24, 0.08), 30, (2400, 1600, 90)]),
    "zone": phrase([(1800, 1800, 55), 45, (2400, 2400, 75)]),
    "happy": phrase([(1600, 1600, 230, 16, 0.16), 20, (1800, 2800, 140)]),
    "end": phrase([(1200, 1200, 70), 20, (1500, 1500, 70), 20, (1800, 1800, 70), 20, (2400, 2400, 220, 28, 0.07), 30, (1600, 3000, 220)]),
}


def chirp_for(line_id):
    if re.fullmatch(r"z\d+-where-\d+", line_id):
        return "zone"
    if line_id.startswith("enc-"):
        return "happy"
    if line_id.startswith("end-"):
        return "end"
    return None


# ---------- loudness and files ----------


def loudness(signals):
    """Integrated loudness (LUFS) of all the signals one after the other."""
    joined = np.concatenate([np.concatenate([s, silence(300)]) for s in signals])
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "all.wav"
        sf.write(src, joined, RATE, subtype="FLOAT")
        result = subprocess.run(
            ["ffmpeg", "-hide_banner", "-i", str(src), "-af", "loudnorm=print_format=json", "-f", "null", "-"],
            check=True, capture_output=True, text=True,
        )
    report = result.stderr[result.stderr.rindex("{") : result.stderr.rindex("}") + 1]
    return float(json.loads(report)["input_i"])


def write_mp3(x, gain_db, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    # Not clipped here: the limiter brings the peaks down smoothly (a hard clip would crackle).
    y = (x * 10 ** (gain_db / 20)).astype(np.float32)
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "x.wav"
        sf.write(src, y, RATE, subtype="FLOAT")
        subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-af", "alimiter=limit=0.84:level=false",
             "-ac", "1", "-ar", str(RATE), "-c:a", "libmp3lame", "-q:a", "5", str(path)],
            check=True,
        )


# ---------- Google ----------


def tighten(x, longest=LONGEST_PAUSE, threshold=0.01):
    """Shortens every pause inside a line to at most `longest` seconds (cut in the middle of the pause)."""
    quiet = np.convolve(np.abs(x) > threshold, np.ones(240), "same") == 0  # 10 ms
    keep = np.ones(len(x), dtype=bool)
    edges = np.flatnonzero(np.diff(np.concatenate([[0], quiet.astype(int), [0]])))
    limit = int(longest * RATE)
    for start, end in zip(edges[::2], edges[1::2]):
        if end - start > limit and start > 0 and end < len(x):  # inside the line, not its ends
            keep[start + limit // 2 : end - limit // 2] = False
    return x[keep]


def google(voice, text, refresh=False):
    """One piece of text in one Google voice, as a trimmed float signal. Google's answers are kept
    in the cache, so changing what is done with them never needs to ask Google again."""
    path = CACHE / f"{hashlib.sha1(f'{ENGINE}|{voice}|{text}'.encode()).hexdigest()[:16]}.wav"
    if path.exists() and not refresh:
        return sf.read(path, dtype="float32")[0]
    body = json.dumps({
        "input": {"text": text},
        "voice": {"languageCode": "fr-FR", "name": f"fr-FR-Chirp3-HD-{voice}"},
        "audioConfig": {"audioEncoding": "LINEAR16", "sampleRateHertz": RATE, "speakingRate": SPEED},
    })
    cmd = ["curl", "-sS", "-X", "POST", "-H", "Content-Type: application/json", "--data-binary", "@-", URL]
    key = os.environ.get("GOOGLE_TTS_API_KEY")
    if key:  # otherwise the network secret of the cloud environment adds it
        cmd[3:3] = ["-H", f"X-Goog-Api-Key: {key}"]
    for attempt in range(4):
        r = subprocess.run(cmd, input=body.encode(), capture_output=True)
        try:
            x, rate = sf.read(io.BytesIO(base64.b64decode(json.loads(r.stdout)["audioContent"])), dtype="float32")
            assert rate == RATE
            x = trim(x)
            path.parent.mkdir(parents=True, exist_ok=True)
            sf.write(path, x, RATE, subtype="FLOAT")
            print(f"Google {voice}: {text}", flush=True)
            return x
        except Exception:
            if attempt == 3:
                raise RuntimeError(f"Google did not answer for {voice}: {r.stdout[:300]!r} {r.stderr[:200]!r}")


def synthesize(voice, text, refresh=False):
    """One line; parts separated by "… " are said one by one, with a real pause in between."""
    parts = [part if part.endswith("…") else part + "…" for part in text.split("… ")] if "… " in text else [text]
    out = []
    for part in parts:
        out += [tighten(google(voice, part, refresh)), silence(PAUSE_MS)]
    return np.concatenate(out[:-1])


def main():
    global CACHE
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--cache", type=Path, default=CACHE)
    parser.add_argument("--only", nargs="*", help="line ids to make again (default: all)")
    args = parser.parse_args()

    script = json.loads((ROOT / "data/script.json").read_text(encoding="utf-8"))
    lines = script["lines"]
    CACHE = args.cache
    only = set(args.only or [])

    base = {}
    for google_voice in sorted(set(GOOGLE_VOICE.values())):
        with ThreadPoolExecutor(6) as pool:
            got = pool.map(lambda item: synthesize(google_voice, item[1], item[0] in only), lines.items())
            base[google_voice] = dict(zip(lines, got))

    manifest = {"rate": RATE, "voices": {}}
    for voice in VOICES:
        processed = {line_id: EFFECTS[voice](x) for line_id, x in base[GOOGLE_VOICE[voice]].items()}
        gain = TARGET_LUFS - loudness(list(processed.values()))
        if voice == "robot":
            # the chirps at CHIRP_LUFS once the voice's gain is applied
            scale = 10 ** ((CHIRP_LUFS - loudness(list(CHIRPS.values())) - gain) / 20)
            for line_id in processed:
                if chirp_for(line_id):
                    processed[line_id] = np.concatenate([CHIRPS[chirp_for(line_id)] * scale, processed[line_id]])
            processed["fx-in"] = CHIRPS["hello"] * scale
        files = {}
        for line_id, x in processed.items():
            mp3 = ROOT / "audio" / voice / f"{line_id}.mp3"
            write_mp3(x, gain, mp3)
            # [length in seconds, fingerprint of the file: phones fetch it again only when it changes]
            files[line_id] = [round(len(x) / RATE, 2), hashlib.sha1(mp3.read_bytes()).hexdigest()[:10]]
        entry = {"gainDb": round(gain, 1), "lines": files}
        if voice == "robot":
            entry["before"] = "fx-in"
        manifest["voices"][voice] = entry
        print(f"{voice}: {len(files)} files, gain {gain:+.1f} dB", flush=True)

    # Files of lines that no longer exist in the script are removed.
    for voice in VOICES:
        for mp3 in (ROOT / "audio" / voice).glob("*.mp3"):
            if mp3.stem not in manifest["voices"][voice]["lines"]:
                mp3.unlink()

    (ROOT / "audio/voices.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
