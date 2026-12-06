"""Build audio/ep01/bed.wav: music (ducked under the voice) + synthesized SFX timed to words.json.
The render then mixes voice + bed with musicDb 0."""
import json, subprocess, sys
import numpy as np
from scipy import signal

SR = 44100
ROOT = '/home/user/channel/audio/ep01/'
END = float(sys.argv[1]) if len(sys.argv) > 1 else 41.6
W = json.load(open(ROOT + 'words.json'))['words']
w = lambda i: W[i]['t0']
rng = np.random.default_rng(7)


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)


def db(x): return 10 ** (x / 20)
def rms(x): return np.sqrt((x ** 2).mean() + 1e-12)
def env(n, a, d): t = np.arange(n) / SR; return np.minimum(t / max(a, 1e-4), 1) * np.exp(-t / d)
def lp(x, f, o=4): return signal.sosfilt(signal.butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=4): return signal.sosfilt(signal.butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return signal.sosfilt(signal.butter(o, [a, b], 'band', fs=SR, output='sos'), x)
def noise(sec): return rng.standard_normal(int(sec * SR))


def sweep(f0, f1, sec, curve=1.0):
    t = np.linspace(0, 1, int(sec * SR)) ** curve
    f = f0 * (f1 / f0) ** t
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def cannon(): n = int(1.6 * SR); return 0.9 * lp(noise(1.6), 900) * env(n, .002, .22) + 0.8 * sweep(70, 38, 1.6) * env(n, .003, .35)
def thud(g=1.0): n = int(.5 * SR); return g * (0.9 * sweep(110, 55, .5) * env(n, .001, .09) + 0.4 * lp(noise(.5), 1500) * env(n, .001, .03))


def whoosh(sec):
    n = int(sec * SR); t = np.linspace(0, 1, n)
    shape = np.sin(np.pi * t) ** 1.5
    return 0.35 * bp(noise(sec), 500, 3500) * shape + 0.12 * sweep(1700, 700, sec) * shape


def roll(sec):
    n = int(sec * SR); t = np.arange(n) / SR
    shape = np.minimum(t / .08, 1) * np.minimum((sec - t) / .3, 1)
    return 0.6 * lp(noise(sec), 260) * (0.7 + 0.3 * np.sin(2 * np.pi * 9 * t)) * shape


def knock():
    n = int(.6 * SR); t = np.arange(n) / SR
    tone = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in [(430, .6, .18), (1012, .35, .09), (1720, .22, .05), (2930, .12, .03)])
    return 0.8 * tone + 0.3 * hp(noise(.6), 2000) * env(n, .0005, .006)


def fuse(sec):
    n = int(sec * SR); t = np.arange(n) / SR
    hiss = hp(noise(sec), 3500) * (0.6 + 0.4 * np.abs(lp(noise(sec), 6)) * 3)
    crack = np.zeros(n); idx = rng.integers(0, n - 200, int(sec * 25)); crack[idx] = rng.uniform(.5, 1, len(idx))
    crack = hp(np.convolve(crack, np.exp(-np.arange(150) / 20), 'same'), 2000)
    fade = np.minimum(t / .5, 1) * np.minimum((sec - t) / .4, 1)
    return (0.10 * hiss + 0.25 * crack) * fade


def big_boom():
    sec = 3.2; n = int(sec * SR)
    body = 1.0 * lp(noise(sec), 700) * env(n, .003, .55)
    sub = 1.1 * sweep(60, 28, sec) * env(n, .004, .8)
    crack = 0.6 * hp(noise(sec), 1500) * env(n, .0005, .05)
    deb = np.zeros(n); idx = rng.integers(int(.2 * SR), int(2.4 * SR), 90); deb[idx] = rng.uniform(.3, 1, 90)
    deb = bp(np.convolve(deb, np.exp(-np.arange(400) / 60), 'same'), 1500, 6000) * 0.5
    return body + sub + crack + deb


def steps(sec, rate=7):
    n = int(sec * SR); out = np.zeros(n)
    for k in range(int(sec * rate)):
        s = int((k / rate + rng.uniform(-.02, .02)) * SR)
        if 0 <= s < n - 4000:
            out[s:s + 4000] += 0.35 * lp(noise(4000 / SR), 900) * env(4000, .001, .02)
    return out


def gong():
    sec = 3.0; n = int(sec * SR); t = np.arange(n) / SR
    parts = [(98, .7, 1.6), (196.5, .45, 1.2), (263, .3, .9), (391, .2, .6), (588, .12, .4)]
    beat = 1 + 0.15 * np.sin(2 * np.pi * 3.2 * t)
    return sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in parts) * beat * np.minimum(t / .006, 1)


voice = load(ROOT + 'voice.mp3')
vref = rms(voice[np.abs(voice).max(1) > 0.02])          # level of the spoken parts
N = int(END * SR)
bed = np.zeros((N, 2))


def put(sig, t, gain_db, pan=0.0):
    s = int(t * SR); sig = sig[:max(0, N - s)]
    sig = sig / (np.abs(sig).max() + 1e-9) * vref * 2.8 * db(gain_db)   # peak relative to voice rms
    bed[s:s + len(sig), 0] += sig * (1 - max(pan, 0))
    bed[s:s + len(sig), 1] += sig * (1 + min(pan, 0))


# --- SFX timeline (seconds come from the real word timings)
land = w(12) + 0.35
put(cannon(), w(10) - 0.05, -2, -0.3)
put(whoosh(land - w(10) - 0.05), w(10) + 0.05, -10, 0.2)
put(thud(), land, -3)
put(thud(.6), w(12) + 0.75, -9)
put(roll(0.8), w(12) + 0.78, -12)
put(roll(0.7), w(28) + 0.2, -11)
put(knock(), w(30) + 0.02, -6, -0.2)
put(knock(), w(30) + 0.28, -8, 0.2)
put(roll(0.6), w(33) + 0.1, -12)
put(fuse(w(64) - w(48) + 0.6), w(48) - 0.1, -9)
put(fuse(0.9), w(64), -6)                      # fuse right before the blast, closer
put(big_boom(), w(67), 1)
put(steps(w(84) + 1.6 - w(81)), w(81) + 0.1, -12)
put(gong(), w(97) - 0.05, -5)

# --- music: -18 dB under the voice, silent gap before the blast, back after, fade out at the end
mus = load(ROOT + 'cand/music_a.mp3')[:N]
mus = np.pad(mus, ((0, N - len(mus)), (0, 0)))
mus = mus / rms(mus) * vref * db(-16)
t = np.arange(N) / SR
g = np.ones(N)
g = np.where((t > w(66) - 0.1) & (t < w(67)), np.clip(1 - (t - (w(66) - 0.1)) / .3, 0.05, 1), g)   # drop out into the pause
g = np.where((t >= w(67)) & (t < w(67) + 2.5), 0.05 + 0.95 * np.clip((t - w(67) - 0.8) / 1.7, 0, 1), g)  # swell back under the boom tail
g *= np.clip((END - t) / 1.8, 0, 1)
bed += mus * g[:, None]

peak = np.abs(bed + np.pad(voice[:N], ((0, max(0, N - len(voice))), (0, 0)))).max()
if peak > 0.98: bed *= 0.98 / peak; print('bed scaled by %.2f to avoid clipping' % (0.98 / peak))
out = ROOT + 'bed.wav'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', out],
               input=bed.astype(np.float32).tobytes(), check=True)
print('wrote', out, round(N / SR, 2), 's')
