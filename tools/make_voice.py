"""Records the fixed answers in public/voice with Kokoro, an open-source voice (Apache 2.0).

    pip install kokoro-onnx soundfile
    python tools/make_voice.py kokoro-v1.0.onnx voices-v1.0.bin

The two model files are on https://github.com/thewh1teagle/kokoro-onnx/releases.
Needs ffmpeg. If you change an answer in public/topics.js, change it here too.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

VOICE, SPEED, PAUSE = "af_heart", 0.88, 0.55

LINES = {
    "headache": [
        "Rest in a quiet, dark room.",
        "Stay hydrated. Eight to ten glasses of water a day.",
        "Apply a cold compress to your forehead.",
        "Consider over the counter pain relief, as directed.",
    ],
    "dehydration": [
        "The symptoms are a dry mouth, dizziness, and dark urine.",
        "Drink water, or an electrolyte solution.",
        "Rest somewhere cool.",
        "Seek help if it's severe.",
    ],
    "blood-pressure": [
        "Normal is one twenty over eighty, or below.",
        "High is above one thirty over eighty.",
        "Monitor it regularly.",
        "Lifestyle changes help.",
    ],
    "fever": [
        "A mild fever is ninety nine to one hundred point four degrees Fahrenheit.",
        "Moderate is one hundred point four to one hundred and two.",
        "Above one hundred and two is high, and needs attention.",
        "Stay hydrated, and rest.",
    ],
    "heart-rate": [
        "A normal resting heart rate is sixty to one hundred beats per minute.",
        "For athletes, it can be forty to sixty.",
        "Check your pulse at your wrist or neck.",
        "See a doctor if it's irregular.",
    ],
    "sos-not-connected": [
        "Nobody was contacted.",
        "If you need help now, call nine one one, or your local emergency number.",
    ],
}

if __name__ == "__main__":
    kokoro = Kokoro(sys.argv[1], sys.argv[2])
    out = Path(__file__).parent.parent / "public" / "voice"
    for name, lines in LINES.items():
        parts = []
        for line in lines:
            sound, rate = kokoro.create(line, voice=VOICE, speed=SPEED, lang="en-us")
            parts += [sound, np.zeros(int(rate * PAUSE), dtype=sound.dtype)]
        wav = out / f"{name}.wav"
        sf.write(wav, np.concatenate(parts[:-1]), rate)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", wav, "-af", "loudnorm=I=-18:TP=-2",
                        "-ar", "24000", "-b:a", "56k", wav.with_suffix(".mp3")], check=True)
        wav.unlink()
