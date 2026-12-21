"""Round 5: droid-style robot voices (original sounds, not copied from any film).

    python tools/voices/samples_droid.py MODELS OUT

Each sample says the same five lines of the script, with the same pauses:
  robot-actuel     the robot voice as in the app today (beeps before and after)
  droide           new: robotised voice with a stepped melody + droid chirps
  droide-poli      new: expressive voice, notes snapped to a scale, metallic resonance + chirps
  robot-bips       the robot voice of today + the same droid chirps
"""
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import parselmouth
import soundfile as sf
from parselmouth.praat import call

sys.path.insert(0, str(Path(__file__).resolve().parent))
import make_voices as mv  # noqa: E402

MODELS = Path(sys.argv[1])
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
RATE = mv.RATE

LINES = [
    ("hello", "Joyeux lundi !"),
    (None, "On se brosse les dents pendant trois minutes. C'est parti !"),
    ("zone", "D'abord, le dessus des dents du fond, en haut à droite. Fais des petits allers-retours."),
    ("happy", "Tu brosses très bien !"),
    ("end", "Et voilà ! Tes dents brillent comme des étoiles !"),
]
GAP_MS = 750

# ---------- droid chirps: little synthesised whistles and blips ----------


def tone(f0, f1, ms, vib_rate=0.0, vib_depth=0.0):
    n = int(RATE * ms / 1000)
    t = np.arange(n) / RATE
    f = f0 * (f1 / f0) ** (t / (ms / 1000))
    if vib_rate:
        f = f * (1 + vib_depth * np.sin(2 * np.pi * vib_rate * t))
    phase = 2 * np.pi * np.cumsum(f) / RATE
    y = np.sin(phase) + 0.2 * np.sin(2 * phase)
    env = np.minimum(1, np.minimum(t / 0.008, (t[-1] - t) / 0.025))
    return (y * env).astype(np.float32)


def phrase(parts):
    out = []
    for p in parts:
        out += [tone(*p) if isinstance(p, tuple) else mv.silence(p)]
    return np.concatenate(out + [mv.silence(120)])


CHIRPS = {
    # « bi-dou-bip ! » hello
    "hello": phrase([(1500, 1500, 60), 35, (1100, 2200, 120), 25, (2000, 2000, 170, 24, 0.08), 30, (2400, 1600, 90)]),
    # « bip-bip » : on change de coin
    "zone": phrase([(1800, 1800, 55), 45, (2400, 2400, 75)]),
    # happy trill, then up
    "happy": phrase([(1600, 1600, 230, 16, 0.16), 20, (1800, 2800, 140)]),
    # celebration: little arpeggio, warble, « whee ! »
    "end": phrase([(1200, 1200, 70), 20, (1500, 1500, 70), 20, (1800, 1800, 70), 20, (2400, 2400, 220, 28, 0.07), 30, (1600, 3000, 220)]),
}

# ---------- voices ----------


def pitch_track(x):
    sound = parselmouth.Sound(x.astype(np.float64), sampling_frequency=RATE)
    pitch = sound.to_pitch(time_step=0.01, pitch_floor=75, pitch_ceiling=600)
    return pitch.xs(), pitch.selected_array["frequency"]


def robotise(x, f_at, n=512):
    """Each frame keeps the voice's sound colour but loses its own phase: a buzz at f_at(t) Hz."""
    win = np.hanning(n).astype(np.float64)
    out = np.zeros(len(x) + 2 * n)
    weight = np.zeros(len(x) + 2 * n)
    pos = 0.0
    while pos < len(x) - n:
        i = int(pos)
        mag = np.abs(np.fft.rfft(x[i : i + n] * win))
        y = np.fft.fftshift(np.fft.irfft(mag, n)) * win
        out[i : i + n] += y
        weight[i : i + n] += win**2
        pos += RATE / f_at(i / RATE)
    y = out[: len(x)] / np.maximum(weight[: len(x)], 0.05 * weight.max())
    return y.astype(np.float32)


def stepped(x, centre=230.0, squeeze=0.6, step=2):
    """A melody that follows the voice but in whole-tone steps, around one note: a singing droid."""
    xs, f0 = pitch_track(x)
    voiced = f0 > 0
    if not voiced.any():
        return lambda t: centre
    st = np.where(voiced, 12 * np.log2(np.where(voiced, f0, 1) / 200.0), np.nan)
    last = 0.0
    held = []
    for v in st:  # unvoiced: hold the last note
        last = last if np.isnan(v) else v
        held.append(last)
    notes = centre * 2 ** (np.round(np.array(held) * squeeze / step) * step / 12)
    return lambda t: float(notes[min(max(np.searchsorted(xs, t), 0), len(notes) - 1)])


def ffmpeg(x, chain):
    return mv.ffmpeg_filter(x, chain)


def droide(x):
    y = robotise(x, stepped(x))
    return ffmpeg(y, "highpass=f=140,acrusher=bits=7:mode=log:aa=1:mix=0.18,treble=g=3:f=3200")


def comb(x, ms=3.2, feedback=0.55):
    d = int(RATE * ms / 1000)
    y = np.copy(x).astype(np.float64)
    for i in range(d, len(y)):
        y[i] += feedback * y[i - d]
    return y.astype(np.float32)


def droide_poli(x):
    sound = parselmouth.Sound(np.concatenate([x, mv.silence(60)]).astype(np.float64), sampling_frequency=RATE)
    # a little lower and more "built", melody kept but squeezed a bit
    s = call(sound, "Change gender", 75, 600, 0.92, 165, 0.8, 1.0)
    manip = call(s, "To Manipulation", 0.01, 75, 600)
    tier = call(manip, "Extract pitch tier")
    call(tier, "Formula", "165 * 2^(round(12*log2(self/165))/12)")  # notes snapped to semitones
    call([tier, manip], "Replace pitch tier")
    y = call(manip, "Get resynthesis (overlap-add)")
    y = call(y, "Resample", RATE, 50).values[0].astype(np.float32)
    metal = 0.5 * y + 0.5 * comb(y) / 2.2
    return ffmpeg(metal, "highpass=f=220,lowpass=f=6500,treble=g=2:f=3000")


# The chirps sit a little under the voice (-16 LUFS): about -21 LUFS.
CHIRP_LUFS = -21.0
_chirp_gain = 10 ** ((CHIRP_LUFS - mv.loudness(list(CHIRPS.values()))) / 20)
CHIRPS = {k: v * _chirp_gain for k, v in CHIRPS.items()}

VOICES = {
    "robot-actuel": (mv.robot, "app"),
    "droide": (droide, "chirps"),
    "droide-poli": (droide_poli, "chirps"),
    "robot-bips": (mv.robot, "chirps"),
}

# ---------- build ----------

from kokoro_onnx import Kokoro  # noqa: E402

kokoro = Kokoro(str(MODELS / "kokoro-v1.0.onnx"), str(MODELS / "voices-v1.0.bin"))
base = [mv.synthesize(kokoro, text) for _, text in LINES]

for name, (effect, beeps) in VOICES.items():
    speech = [effect(x) for x in base]
    gain = 10 ** ((mv.TARGET_LUFS - mv.loudness(speech)) / 20)
    speech = [s * gain for s in speech]
    parts = []
    if beeps == "app":
        parts += [mv.beeps([(880, 90), (660, 140)]), mv.silence(150)]
    for (kind, _), s in zip(LINES, speech):
        if beeps == "chirps" and kind:
            parts += [CHIRPS[kind]]
        parts += [s, mv.silence(GAP_MS)]
    if beeps == "app":
        parts += [mv.beeps([(660, 90), (990, 140)])]
    x = np.concatenate(parts)
    mv.write_mp3(x, 0.0, OUT / f"{name}.mp3")
    sf.write(OUT / f"{name}.wav", x, RATE)
    print(name, f"{len(x) / RATE:.1f}s", "speech LUFS", round(mv.loudness(speech), 1))

chirp_gain_check = mv.loudness(list(CHIRPS.values()))
print("chirps LUFS", round(chirp_gain_check, 1))
