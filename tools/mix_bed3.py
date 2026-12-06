"""Build audio/ep03/bed.wav: music (ducked under the voice) + synthesized SFX timed to words.json.
The render then mixes voice + bed with musicDb 0."""
import json, subprocess, sys
import numpy as np
from scipy import signal

SR = 44100
ROOT = '/home/user/channel/audio/ep03/'
END = float(sys.argv[1]) if len(sys.argv) > 1 else 46.66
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


def roar(sec=1.5):
    n = int(sec * SR); t = np.arange(n) / SR
    f = 150 + 120 * np.exp(-t / .25)
    saw = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR)
    rough = 0.6 + 0.4 * np.abs(lp(noise(sec), 40)) * 4
    body = lp(saw, 1400) * rough + 0.7 * bp(noise(sec), 300, 2500) * rough
    return body * np.minimum(t / .05, 1) * np.clip((sec - t) / .6, 0, 1)

def growl(sec):
    n = int(sec * SR); t = np.arange(n) / SR
    saw = signal.sawtooth(2 * np.pi * (75 + 8 * np.sin(2 * np.pi * .7 * t)) * t)
    am = 0.5 + 0.5 * np.sin(2 * np.pi * 11 * t) * (0.6 + 0.4 * np.sin(2 * np.pi * .4 * t))
    return lp(saw + 0.4 * noise(sec), 500) * am * np.minimum(t / .4, 1) * np.clip((sec - t) / .5, 0, 1)

def rustle(sec):
    n = int(sec * SR); out = np.zeros(n)
    for k in range(int(sec * 18)):
        s = rng.integers(0, max(1, n - 3000)); out[s:s + 3000] += rng.uniform(.3, 1) * bp(noise(3000 / SR), 1500, 7000) * env(3000, .002, .015)
    return out

def crickets(sec):
    n = int(sec * SR); t = np.arange(n) / SR
    gate = (np.sin(2 * np.pi * 14 * t) > 0.3) * (np.sin(2 * np.pi * .9 * t) > -0.2)
    return 0.3 * np.sin(2 * np.pi * 4300 * t) * lp(gate.astype(float), 200) + 0.15 * np.sin(2 * np.pi * 5100 * t + 1) * lp((np.sin(2 * np.pi * 11 * t + 2) > .5) * (np.sin(2 * np.pi * .6 * t + 1) > 0).astype(float), 200)

def wind(sec):
    n = int(sec * SR); t = np.arange(n) / SR
    return bp(noise(sec), 200, 900) * (0.5 + 0.5 * np.sin(2 * np.pi * .23 * t)) * np.minimum(t / 1, 1) * np.clip((sec - t) / 1, 0, 1)

def thwack():
    n = int(.35 * SR); t = np.arange(n) / SR
    return 0.7 * lp(noise(.35), 2500) * env(n, .0005, .02) + 0.6 * np.sin(2 * np.pi * 180 * t) * np.exp(-t / .06) * np.sin(2 * np.pi * 22 * t)

def clang():
    n = int(1.0 * SR); t = np.arange(n) / SR
    return sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in [(820, .5, .25), (1330, .4, .2), (2210, .3, .12), (3470, .2, .08)]) + 0.4 * hp(noise(1.0), 3000) * env(n, .0005, .01)

def boing(sec=0.9):
    n = int(sec * SR); t = np.arange(n) / SR
    f = 260 + 140 * np.sin(2 * np.pi * 5 * t) * np.exp(-t / .5)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .35)

def shimmer():
    return 0.6 * sweep(1200, 4200, .5, .6) * env(int(.5 * SR), .01, .2)

def ding():
    n = int(1.6 * SR); t = np.arange(n) / SR
    return sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in [(1568, .6, .6), (3136, .3, .3), (2093, .3, .5)])

def snore(sec):
    n = int(sec * SR); t = np.arange(n) / SR
    return lp(noise(sec), 400) * np.clip(np.sin(2 * np.pi * .55 * t), 0, 1) ** 2

def birds(sec):
    out = np.zeros(int(sec * SR))
    for k in range(int(sec * 1.5)):
        s = rng.integers(0, len(out) - SR); c = sweep(rng.uniform(2500, 3500), rng.uniform(3800, 5000), .12) * env(int(.12 * SR), .005, .05)
        for r in range(rng.integers(2, 4)): o = s + int(r * .16 * SR); out[o:o + len(c)] += c
    return out

def crack():
    n = int(.7 * SR); out = np.zeros(n)
    for k in range(9):
        s = int(rng.uniform(0, .25) * SR); m = int(.08 * SR)
        out[s:s + m] += rng.uniform(.4, 1) * bp(noise(m / SR), 800, 5000) * env(m, .0005, .012)
    return out + 0.6 * lp(noise(.7), 600) * env(n, .002, .12)

def creak(sec=0.8):
    n = int(sec * SR); t = np.arange(n) / SR
    f = 180 + 60 * np.sin(2 * np.pi * 1.3 * t)
    saw = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR) * (1 + 0.6 * np.sign(np.sin(2 * np.pi * 23 * t)))
    return bp(saw, 300, 2500) * env(n, .05, sec * .6)

def hammer():
    c = 0.7 * clang(); c[:int(.5 * SR)] += thud(.6); return c

def tick(sec, rate=2.0):
    out = np.zeros(int(sec * SR))
    for k in range(int(sec * rate)):
        s = int(k / rate * SR); c = bp(noise(.03), 2000, 6000) * env(int(.03 * SR), .0005, .006)
        out[s:s + len(c)] += c * (1 if k % 2 else .7)
    return out

def drip():
    n = int(.25 * SR); return sweep(900, 1700, .25) * env(n, .002, .05)

def page(): n = int(.3 * SR); return bp(noise(.3), 1200, 6000) * env(n, .03, .08)

def drone(sec):
    n = int(sec * SR); t = np.arange(n) / SR
    x = sum(np.sin(2 * np.pi * f * t) for f in (110, 130.8, 164.8))
    return x * np.minimum(t / 1.5, 1) * np.clip((sec - t) / 1.0, 0, 1)

voice = load(ROOT + 'voice.mp3')
vref = rms(voice[np.abs(voice).max(1) > 0.02])
N = int(END * SR)
bed = np.zeros((N, 2))

def put(sig, t, gain_db, pan=0.0):
    s = int(t * SR); sig = sig[:max(0, N - s)]
    sig = sig / (np.abs(sig).max() + 1e-9) * vref * 2.8 * db(gain_db)
    bed[s:s + len(sig), 0] += sig * (1 - max(pan, 0))
    bed[s:s + len(sig), 1] += sig * (1 + min(pan, 0))

# courtyard: palanquin breaks, minister shouts
put(creak(1.1), 0.0, -8, -.2); put(steps(1.1, 5), 0.0, -14)
put(crack(), w(3) - .05, -2); put(whoosh(.4), w(3), -8)
put(thud(), w(3) + .2, -1); put(big_boom(), w(3) + .25, -6)
put(thud(.6), w(4) + .3, -9, .3)
shout = load(ROOT + 'cand/shout_gideon.mp3'); s = int(4.8 * SR); sh = shout[:N - s]
sh = sh / rms(sh[np.abs(sh).max(1) > 0.02]) * vref * db(1.5); bed[s:s + len(sh)] += sh
put(boing(.6), w(8) + .1, -12)
# workshop
for k, d in enumerate((0, .35, .7, 1.5, 1.85)): put(hammer(), w(14) + d, -11, (-.3, .3)[k % 2])
for k in range(3): put(knock(), w(18) + .1 + k * .22, -10)
put(shimmer(), w(19), -9); put(ding(), w(20) + .1, -12)
put(steps(1.6, 6), w(22), -13)
# water clock + bell
put(tick(w(30) - w(26), 2.5), w(26), -16)
for d in (0, .6, 1.2): put(drip(), w(26) + d, -14)
put(whoosh(.25), w(30) - .25, -10)
put(ding(), w(30), -2); put(gong(), w(30), -8)
put(shimmer(), w(31) + .2, -12)
# night sky
put(crickets(w(39) - w(34)), w(34), -18)
put(shimmer(), w(35), -11)
# promotion
put(ding(), w(41), -6); put(shimmer(), w(41) + .05, -8)
# 1442: broken palanquin again, jail
put(crack(), w(45) - .1, -6); put(thud(.8), w(45) + .1, -6)
put(steps(1.2, 6), w(50) - .6, -14)
put(whoosh(.3), w(51) - .2, -9); put(thud(), w(51), -1); put(clang(), w(51) + .02, -5)
# paddle
for d in (w(53), w(54)): put(whoosh(.3), d - .25, -8, .3); put(thwack(), d, -4)
put(ding(), w(57) + .1, -14)
put(thud(.7), w(61) + .05, -6)
# disappears
put(wind(w(80) - w(64)), w(64), -17)
put(steps(3.0, 4), w(64) + .2, -15)
for d in range(4): put(page(), w(70) + d * .7, -9, (-.2, .2)[d % 2])
put(drone(w(80) - w(70)), w(70), -18)
# reveal
put(whoosh(.5), w(83) - .45, -8)
put(gong(), w(83), -2); put(shimmer(), w(83) + .05, -7)

mus = load(ROOT + 'cand/music_a.mp3')[:N]
mus = np.pad(mus, ((0, max(0, N - len(mus))), (0, 0)))
mus = mus / rms(mus) * vref * db(-16)
t = np.arange(N) / SR
g = np.ones(N)
g = np.where((t > w(3)) & (t < w(3) + 1.2), 0.35, g)                 # make room for the crash
g = np.where((t > 4.7) & (t < 6.2), 0.3, g)                           # and the shout
g = np.where((t > w(51) - .1) & (t < w(51) + .8), 0.4, g)
g = np.where((t > w(82)) & (t < w(83)), np.clip(1 - (t - w(82)) / .4, .1, 1), g)   # dropout before the name
g = np.where(t >= w(83), .1 + .9 * np.clip((t - w(83) - .3) / .6, 0, 1), g)
g = lp(g, 8)
g *= np.clip((END - t) / 1.2, 0, 1)
bed += mus * g[:, None]
peak = np.abs(bed + np.pad(voice[:N], ((0, max(0, N - len(voice))), (0, 0)))).max()
if peak > 0.98: bed *= 0.98 / peak; print('bed scaled by %.2f' % (0.98 / peak))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', ROOT + 'bed.wav'], input=bed.astype(np.float32).tobytes(), check=True)
print('wrote bed', round(N / SR, 2))
