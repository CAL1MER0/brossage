"""Round 6: the three voices made from Google voices (Leda for Naturelle and Souris, men's voices
for the robot). Same five lines as the droid round, with the droid chirps on the robots.

    python tools/voices/samples_google_round6.py OUT
"""
import base64
import io
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import parselmouth
import soundfile as sf
from parselmouth.praat import call

sys.path.insert(0, str(Path(__file__).resolve().parent))
import make_voices as mv  # noqa: E402

OUT = Path(sys.argv[1])
(OUT / "wav").mkdir(parents=True, exist_ok=True)
RATE = 24000
SPEED = 0.9
URL = "https://texttospeech.googleapis.com/v1/text:synthesize"
LINES = [
    ("hello", "Joyeux lundi !"),
    (None, "On se brosse les dents pendant trois minutes. C'est parti !"),
    ("zone", "D'abord, le dessus des dents du fond, en haut à droite. Fais des petits allers-retours."),
    ("happy", "Tu brosses très bien !"),
    ("end", "Et voilà ! Tes dents brillent comme des étoiles !"),
]
GAP_MS = 750


def say(name, text):
    body = json.dumps({
        "input": {"text": text},
        "voice": {"languageCode": "fr-FR", "name": f"fr-FR-Chirp3-HD-{name}"},
        "audioConfig": {"audioEncoding": "LINEAR16", "sampleRateHertz": RATE, "speakingRate": SPEED},
    })
    for attempt in range(3):
        r = subprocess.run(["curl", "-sS", "-X", "POST", "-H", "Content-Type: application/json", "--data-binary", "@-", URL],
                           input=body.encode(), capture_output=True)
        try:
            x, rate = sf.read(io.BytesIO(base64.b64decode(json.loads(r.stdout)["audioContent"])), dtype="float32")
            return mv.trim(x)
        except Exception:
            if attempt == 2:
                raise RuntimeError(f"{name}: {r.stdout[:300]!r}")


# ---------- chirps (as in round 5) ----------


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
    return np.concatenate([tone(*p) if isinstance(p, tuple) else mv.silence(p) for p in parts] + [mv.silence(120)])


CHIRPS = {
    "hello": phrase([(1500, 1500, 60), 35, (1100, 2200, 120), 25, (2000, 2000, 170, 24, 0.08), 30, (2400, 1600, 90)]),
    "zone": phrase([(1800, 1800, 55), 45, (2400, 2400, 75)]),
    "happy": phrase([(1600, 1600, 230, 16, 0.16), 20, (1800, 2800, 140)]),
    "end": phrase([(1200, 1200, 70), 20, (1500, 1500, 70), 20, (1800, 1800, 70), 20, (2400, 2400, 220, 28, 0.07), 30, (1600, 3000, 220)]),
}
_g = 10 ** ((-21.0 - mv.loudness(list(CHIRPS.values()))) / 20)
CHIRPS = {k: v * _g for k, v in CHIRPS.items()}

# ---------- effects ----------


def praat(x):
    return parselmouth.Sound(np.concatenate([x, mv.silence(60)]).astype(np.float64), sampling_frequency=RATE)


def resample(s):
    return call(s, "Resample", RATE, 50).values[0].astype(np.float32)


def souris(semitones):
    def effect(x):
        factor = 2 ** (semitones / 12)
        return mv.ffmpeg_filter(x, f"asetrate={RATE}*{factor:.4f},aresample={RATE},atempo={1.08 / factor:.4f}")
    return effect


def classique(x):
    """Today's robot recipe on a man's voice: one note (130 Hz), half ring-modulated, short echo."""
    flat = resample(call(praat(x), "Change gender", 75, 600, 1.0, 130, 0.0, 1.0))
    return mv.ffmpeg_filter(flat, mv.ROBOT_CHAIN, ring_hz=30)


def robotise(x, f_at, n=512):
    win = np.hanning(n)
    out = np.zeros(len(x) + 2 * n)
    weight = np.zeros(len(x) + 2 * n)
    pos = 0.0
    while pos < len(x) - n:
        i = int(pos)
        y = np.fft.fftshift(np.fft.irfft(np.abs(np.fft.rfft(x[i : i + n] * win)), n)) * win
        out[i : i + n] += y
        weight[i : i + n] += win**2
        pos += RATE / f_at(i / RATE)
    return (out[: len(x)] / np.maximum(weight[: len(x)], 0.05 * weight.max())).astype(np.float32)


def stepped(x, centre, squeeze=0.6, step=2):
    """Follows the voice's melody in whole-tone steps around `centre` (relative to the voice's own median)."""
    pitch = praat(x).to_pitch(time_step=0.01, pitch_floor=60, pitch_ceiling=500)
    xs, f0 = pitch.xs(), pitch.selected_array["frequency"]
    voiced = f0 > 0
    if not voiced.any():
        return lambda t: centre
    med = np.median(f0[voiced])
    held, last = [], 0.0
    for v, f in zip(voiced, f0):
        last = 12 * np.log2(f / med) if v else last
        held.append(last)
    notes = centre * 2 ** (np.round(np.array(held) * squeeze / step) * step / 12)
    return lambda t: float(notes[min(np.searchsorted(xs, t), len(notes) - 1)])


def droide(x):
    y = robotise(x, stepped(x, 170.0))
    return mv.ffmpeg_filter(y, "highpass=f=110,acrusher=bits=7:mode=log:aa=1:mix=0.18,treble=g=3:f=3200")


def comb(x, ms=3.2, feedback=0.55):
    d = int(RATE * ms / 1000)
    y = x.astype(np.float64).copy()
    for i in range(d, len(y)):
        y[i] += feedback * y[i - d]
    return y.astype(np.float32)


def droide_poli(x):
    s = call(praat(x), "Change gender", 60, 500, 1.0, 125, 0.8, 1.0)
    manip = call(s, "To Manipulation", 0.01, 60, 500)
    tier = call(manip, "Extract pitch tier")
    call(tier, "Formula", "125 * 2^(round(12*log2(self/125))/12)")
    call([tier, manip], "Replace pitch tier")
    y = resample(call(manip, "Get resynthesis (overlap-add)"))
    return mv.ffmpeg_filter(0.5 * y + 0.5 * comb(y) / 2.2, "highpass=f=160,lowpass=f=6500,treble=g=2:f=3000")


# name: (Google voice, effect, chirps)
SAMPLES = {
    "naturelle-leda": ("Leda", lambda x: x, False),
    "souris-leda-8": ("Leda", souris(8), False),
    "souris-leda-6": ("Leda", souris(6), False),
    "robot-classique-rasalgethi": ("Rasalgethi", classique, True),
    "robot-classique-achird": ("Achird", classique, True),
    "droide-rasalgethi": ("Rasalgethi", droide, True),
    "droide-achird": ("Achird", droide, True),
    "droide-poli-rasalgethi": ("Rasalgethi", droide_poli, True),
    "droide-poli-achird": ("Achird", droide_poli, True),
}

base = {}
for voice in sorted({v for v, _, _ in SAMPLES.values()}):
    base[voice] = [say(voice, text) for _, text in LINES]
    print("got", voice, flush=True)

for name, (voice, effect, chirps) in SAMPLES.items():
    speech = [effect(x) for x in base[voice]]
    gain = 10 ** ((mv.TARGET_LUFS - mv.loudness(speech)) / 20)
    parts = []
    for (kind, _), s in zip(LINES, speech):
        if chirps and kind:
            parts.append(CHIRPS[kind])
        parts += [s * gain, mv.silence(GAP_MS)]
    x = np.concatenate(parts[:-1])
    mv.write_mp3(x, 0.0, OUT / f"{name}.mp3")
    sf.write(OUT / "wav" / f"{name}.wav", x, RATE)
    print(name, f"{len(x) / RATE:.1f}s", flush=True)
