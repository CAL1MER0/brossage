"""Makes the sound files of every spoken line, in the three voices.

    python tools/voices/make_voices.py --models DIR [--cache DIR] [--only ID ...]

Reads data/script.json and writes audio/<voice>/<id>.mp3 plus audio/voices.json (the length
of every file, which the app uses to plan the talking, and a fingerprint of it). Lines whose text hasn't changed are
taken from the cache instead of being generated again.

DIR holds the Kokoro model files v1.0 (kokoro-v1.0.onnx and voices-v1.0.bin, from the
kokoro-onnx project). Needs: pip install -r tools/voices/requirements.txt, and ffmpeg.

The three voices (SPEC.md, section 5.2) all start from Kokoro's French voice ff_siwis at
speed 0.95:
  naturelle  no effect
  souris     pitch and voice size raised 8 semitones, tempo x1.08
  robot      made male (Praat "Change gender", resonances x0.84), melody flattened to one
             note at 150 Hz, half ring-modulated at 30 Hz, short echo, brighter; beeps
             before the introduction and after the goodbye (fx-in, fx-out)
Every voice is brought to the same loudness (-16 LUFS over all its lines).
"""
import argparse
import hashlib
import json
import re
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]
RATE = 24000
SPEED = 0.95
TARGET_LUFS = -16.0
VOICES = ["naturelle", "souris", "robot"]
ENGINE = "kokoro-v1.0/ff_siwis/0.95/fix1"  # part of the cache key

# Pronunciation fixes, on the engine's phonemes: no English accent for "week-end", and no
# liaison where French has none ("en haut à droite", "en bas à gauche", "les dents et"...).
PHONEME_FIXES = [
    (r"\(en\)wˈiːkˈɛnd\(fr\)", "wikˈɛnd"),
    (r"ˈot a ", "ˈo a "),
    (r"bˈaz a ", "bˈa a "),
    (r"dˈɑ̃z e ", "dˈɑ̃ e "),
    (r"tuʒˌuʁz a ", "tuʒˌuʁ a "),
    (r"^ˈɔ, ", "ˈo, "),  # "Oh, ..."
    (r"\([a-z-]+\)", ""),  # any other language switch
]
PAUSE_MS = 550  # between the parts of a line written "Trois… deux… un…"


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


def souris(x):
    factor = 2 ** (8 / 12)
    return ffmpeg_filter(x, f"asetrate={RATE}*{factor:.4f},aresample={RATE},atempo={1.08 / factor:.4f}")


def to_male_monotone(x, hz=150, formant_ratio=0.84):
    import parselmouth
    from parselmouth.praat import call

    sound = parselmouth.Sound(np.concatenate([x, silence(60)]).astype(np.float64), sampling_frequency=RATE)
    result = call(sound, "Change gender", 75, 600, formant_ratio, hz, 0.0, 1.0)
    return call(result, "Resample", RATE, 50).values[0].astype(np.float32)


ROBOT_CHAIN = (
    "[0:a]asplit[dry][wet];[wet][1:a]amultiply[ring];"
    "[dry][ring]amix=inputs=2:weights=0.55 0.45:normalize=0,"
    "aecho=0.8:0.6:6:0.3,treble=g=4:f=3000[out]"
)


def robot(x):
    return ffmpeg_filter(to_male_monotone(x), ROBOT_CHAIN, ring_hz=30)


def beeps(notes):
    out = []
    for freq, ms in notes:
        t = np.arange(int(RATE * ms / 1000)) / RATE
        tone = 0.25 * np.sign(np.sin(2 * np.pi * freq * t)) * np.minimum(1, np.minimum(t, t[-1] - t) * 80)
        out += [tone.astype(np.float32), silence(40)]
    return np.concatenate(out)


EFFECTS = {"naturelle": lambda x: x, "souris": souris, "robot": robot}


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
    y = np.clip(x * 10 ** (gain_db / 20), -1, 1)
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "x.wav"
        sf.write(src, y, RATE, subtype="FLOAT")
        subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-af", "alimiter=limit=0.84:level=false",
             "-ac", "1", "-ar", str(RATE), "-c:a", "libmp3lame", "-q:a", "5", str(path)],
            check=True,
        )


def phonemes(kokoro, text):
    result = kokoro.tokenizer.phonemize(text, "fr-fr")
    for pattern, replacement in PHONEME_FIXES:
        result = re.sub(pattern, replacement, result)
    return result


def synthesize(kokoro, text):
    """One line; parts separated by "… " are said one by one, with a real pause in between."""
    parts = [part if part.endswith("…") else part + "…" for part in text.split("… ")] if "… " in text else [text]
    out = []
    for part in parts:
        samples, rate = kokoro.create(phonemes(kokoro, part), voice="ff_siwis", speed=SPEED, is_phonemes=True)
        assert rate == RATE
        out += [trim(samples.astype(np.float32)), silence(PAUSE_MS)]
    return np.concatenate(out[:-1])


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--models", required=True, type=Path)
    parser.add_argument("--cache", type=Path, default=ROOT / "tools/voices/.cache")
    parser.add_argument("--only", nargs="*", help="line ids to make again (default: all)")
    args = parser.parse_args()

    script = json.loads((ROOT / "data/script.json").read_text(encoding="utf-8"))
    lines = script["lines"]
    args.cache.mkdir(parents=True, exist_ok=True)

    kokoro = None
    base = {}
    for i, (line_id, text) in enumerate(lines.items(), 1):
        key = hashlib.sha1(f"{ENGINE}|{text}".encode()).hexdigest()[:16]
        cached = args.cache / f"{key}.wav"
        if cached.exists() and not (args.only and line_id in args.only):
            base[line_id], _ = sf.read(cached, dtype="float32")
            continue
        if kokoro is None:
            from kokoro_onnx import Kokoro

            kokoro = Kokoro(str(args.models / "kokoro-v1.0.onnx"), str(args.models / "voices-v1.0.bin"))
        base[line_id] = synthesize(kokoro, text)
        sf.write(cached, base[line_id], RATE, subtype="FLOAT")
        print(f"[{i}/{len(lines)}] {line_id}: {text}", flush=True)

    manifest = {"rate": RATE, "voices": {}}
    for voice in VOICES:
        processed = {line_id: EFFECTS[voice](x) for line_id, x in base.items()}
        if voice == "robot":
            processed["fx-in"] = beeps([(880, 90), (660, 140)])
            processed["fx-out"] = beeps([(660, 90), (990, 140)])
        gain = TARGET_LUFS - loudness([x for k, x in processed.items() if not k.startswith("fx-")])
        files = {}
        for line_id, x in processed.items():
            mp3 = ROOT / "audio" / voice / f"{line_id}.mp3"
            write_mp3(x, gain, mp3)
            # [length in seconds, fingerprint of the file: phones fetch it again only when it changes]
            files[line_id] = [round(len(x) / RATE, 2), hashlib.sha1(mp3.read_bytes()).hexdigest()[:10]]
        entry = {"gainDb": round(gain, 1), "lines": files}
        if voice == "robot":
            entry.update({"before": "fx-in", "after": "fx-out"})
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
