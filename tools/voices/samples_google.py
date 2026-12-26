"""Samples of Google's Chirp 3 HD French voices: the same three lines in every voice.

    python tools/voices/samples_google.py MODELS OUT

MODELS holds the Kokoro model files (for today's Naturelle, to compare).

Each line is asked for separately (LINEAR16, 24 kHz), trimmed, joined with the app's pause,
and every voice is brought to the app's loudness (-16 LUFS). The API key is added by the
session's network proxy (network secret for texttospeech.googleapis.com); it is never in this file.
"""
import base64
import io
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent))
import make_voices as mv  # noqa: E402

MODELS = Path(sys.argv[1])
OUT = Path(sys.argv[2])
(OUT / "wav").mkdir(parents=True, exist_ok=True)
RATE = 24000
SPEED = 0.9
LINES = [
    "Joyeux lundi ! On se brosse les dents pendant trois minutes. C'est parti !",
    "D'abord, le dessus des dents du fond, en haut à droite. Fais des petits allers-retours.",
    "Tu brosses très bien !",
]
GAP_MS = 650
URL = "https://texttospeech.googleapis.com/v1/text:synthesize"


def voices():
    raw = subprocess.run(["curl", "-sSf", "https://texttospeech.googleapis.com/v1/voices?languageCode=fr-FR"],
                         check=True, capture_output=True).stdout
    return sorted((v["name"], v["ssmlGender"]) for v in json.loads(raw)["voices"] if "Chirp3-HD" in v["name"])


def say(name, text):
    body = json.dumps({
        "input": {"text": text},
        "voice": {"languageCode": "fr-FR", "name": name},
        "audioConfig": {"audioEncoding": "LINEAR16", "sampleRateHertz": RATE, "speakingRate": SPEED},
    })
    for attempt in range(3):
        r = subprocess.run(["curl", "-sS", "-X", "POST", "-H", "Content-Type: application/json", "--data-binary", "@-", URL],
                           input=body.encode(), capture_output=True)
        try:
            audio = base64.b64decode(json.loads(r.stdout)["audioContent"])
            x, rate = sf.read(io.BytesIO(audio), dtype="float32")
            assert rate == RATE
            return mv.trim(x)
        except Exception:
            if attempt == 2:
                raise RuntimeError(f"{name}: {r.stdout[:300]!r}")


def make(item):
    name, gender = item
    parts = []
    for text in LINES:
        parts += [say(name, text), mv.silence(GAP_MS)]
    return name, gender, np.concatenate(parts[:-1])


result = {}
with ThreadPoolExecutor(6) as pool:
    for name, gender, x in pool.map(make, voices()):
        result[name] = (gender, x)
        print(name, gender, f"{len(x) / RATE:.1f}s", flush=True)

# today's Naturelle (Kokoro), same lines and pauses, for comparison
from kokoro_onnx import Kokoro  # noqa: E402

kokoro = Kokoro(str(MODELS / "kokoro-v1.0.onnx"), str(MODELS / "voices-v1.0.bin"))
parts = []
for text in LINES:
    parts += [mv.synthesize(kokoro, text), mv.silence(GAP_MS)]
result["naturelle-today"] = ("FEMALE", np.concatenate(parts[:-1]))

manifest = []
for name, (gender, x) in result.items():
    gain = mv.TARGET_LUFS - mv.loudness([x])
    short = name.replace("fr-FR-Chirp3-HD-", "")
    mv.write_mp3(x, gain, OUT / f"{short}.mp3")
    sf.write(OUT / "wav" / f"{short}.wav", x * 10 ** (gain / 20), RATE)
    manifest.append({"name": short, "gender": gender, "seconds": round(len(x) / RATE, 1)})
(OUT / "manifest.json").write_text(json.dumps(manifest, indent=1))
print(len(manifest), "samples")
