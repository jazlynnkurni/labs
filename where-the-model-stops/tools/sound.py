"""Synthesize the 20 s score: room tone, reward chimes, quiet, placement, pulse, resolve.

Everything is generated here from numpy, no samples. Writes public/score.wav (48 kHz stereo).
Cue times match src/timeline.ts.
"""
import wave
import numpy as np

SR = 48000
DUR = 20.0
N = int(SR * DUR)
t = np.arange(N) / SR
rng = np.random.default_rng(7)
L = np.zeros(N)
R = np.zeros(N)


def env(start, end, fade_in=0.4, fade_out=0.6):
    e = np.zeros(N)
    a, b = int(start * SR), int(end * SR)
    seg = np.ones(b - a)
    fi, fo = int(fade_in * SR), int(fade_out * SR)
    if fi:
        seg[:fi] *= np.linspace(0, 1, fi) ** 2
    if fo:
        seg[-fo:] *= np.linspace(1, 0, fo) ** 2
    e[a:b] = seg
    return e


def lowpass(x, alpha):
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += alpha * (x[i] - acc)
        y[i] = acc
    return y


def onepole(x, cutoff):
    # vectorised one pole via cumulative filter in chunks is overkill here, use scipy-free loop on decimated signal
    dec = 8
    xd = x[::dec]
    a = 1 - np.exp(-2 * np.pi * cutoff / (SR / dec))
    yd = lowpass(xd, a)
    return np.interp(np.arange(len(x)), np.arange(0, len(x), dec)[: len(yd)], yd)


def add(sig, pan=0.0, gain=1.0):
    global L, R
    L += sig * gain * np.sqrt(0.5 * (1 - pan))
    R += sig * gain * np.sqrt(0.5 * (1 + pan))


# 1. Architectural room tone: filtered noise plus a low air drone, whole film, dips at the end
room = onepole(rng.standard_normal(N), 320) * 0.9
room_r = onepole(rng.standard_normal(N), 320) * 0.9
drone = (np.sin(2 * np.pi * 55 * t) * 0.5 + np.sin(2 * np.pi * 82.4 * t + 0.6) * 0.3
         + np.sin(2 * np.pi * 110.2 * t) * 0.15) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.11 * t))
amb = env(0, 19.9, 1.2, 1.6)
L += room * 0.05 * amb
R += room_r * 0.05 * amb
add(drone * amb * 0.035)


def bell(f, start, dur=1.6, gain=0.2, pan=0.0, bright=1.0):
    a = int(start * SR)
    n = min(int(dur * SR), N - a)
    if n <= 0:
        return
    tt = np.arange(n) / SR
    partials = [(1, 1.0), (2.76, 0.35 * bright), (5.4, 0.12 * bright), (8.93, 0.05 * bright)]
    s = sum(amp * np.sin(2 * np.pi * f * k * tt) * np.exp(-tt * (3 + 2.2 * k)) for k, amp in partials)
    s *= np.minimum(1, tt / 0.004)
    sig = np.zeros(N)
    sig[a:a + n] = s
    add(sig, pan, gain)


def click(start, gain=0.25, pan=0.0, tone=2400, decay=90):
    a = int(start * SR)
    n = int(0.08 * SR)
    tt = np.arange(n) / SR
    s = (rng.standard_normal(n) * 0.5 + np.sin(2 * np.pi * tone * tt)) * np.exp(-tt * decay)
    sig = np.zeros(N)
    sig[a:a + n] = s
    add(sig, pan, gain)


# 2. Motivation 0 to 4 s: reward chimes that accelerate and pile up
pent = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5]
times = []
x = 0.35
while x < 3.55:
    times.append(x)
    x += max(0.045, 0.42 * (1 - x / 3.7) ** 1.6)
for i, st in enumerate(times):
    f = pent[(i * 3) % len(pent)] * (2 if i > len(times) * 0.7 and i % 2 else 1)
    prog = st / 3.6
    bell(f, st, dur=1.1, gain=0.05 + 0.07 * prog, pan=float(rng.uniform(-0.8, 0.8)), bright=0.6 + prog)
    if i % 2 == 0:
        click(st + 0.01, gain=0.03 + 0.05 * prog, pan=float(rng.uniform(-0.6, 0.6)), tone=3200)
# rising swell under the pile
sw = env(1.2, 3.75, 2.2, 0.05)
swell = np.sin(2 * np.pi * (220 + 160 * (t - 1.2).clip(0) ** 1.4) * t) * sw
add(onepole(rng.standard_normal(N), 1800) * sw * 0.06 + swell * 0.025)

# 3. The cut to clarity at 3.9 s: a soft air whoosh, then near silence
wh = env(3.55, 4.35, 0.5, 0.3)
add(onepole(rng.standard_normal(N), 900) * wh * 0.22, pan=-0.3)
add(onepole(rng.standard_normal(N), 700) * wh * 0.22, pan=0.3)
# clarity: a single sine, sterile, and the caret ticking very softly
add(np.sin(2 * np.pi * 440 * t) * env(4.5, 7.9, 0.8, 0.8) * 0.012)
for k in range(7):
    click(4.6 + k * 0.5, gain=0.012, tone=1800, decay=160)

# 4. Human judgment 8 to 12 s: warm low pad enters with the hand, placement knock at 10.9 s
pad = (np.sin(2 * np.pi * 130.8 * t) + 0.6 * np.sin(2 * np.pi * 196.0 * t)
       + 0.4 * np.sin(2 * np.pi * 261.6 * t + 1)) * env(8.2, 17.4, 1.6, 1.0)
add(pad * 0.03)
# cloth and air of the arm descending
add(onepole(rng.standard_normal(N), 500) * env(8.9, 10.9, 0.8, 0.2) * 0.1, pan=0.4)
# the placement: acrylic on acrylic, a low knock plus a glassy ring
a = int(10.9 * SR)
n = int(0.5 * SR)
tt = np.arange(n) / SR
knock = np.sin(2 * np.pi * 92 * tt) * np.exp(-tt * 22) + rng.standard_normal(n) * np.exp(-tt * 70) * 0.25
sig = np.zeros(N)
sig[a:a + n] = knock
add(sig, 0.05, 0.42)
bell(1567.98, 10.91, dur=2.2, gain=0.06, pan=0.1, bright=0.5)
bell(783.99, 10.92, dur=2.6, gain=0.05, pan=-0.1, bright=0.4)

# 5. Middle ground 12 to 17 s: map pulse as a soft heartbeat, countdown seconds, recommendation chimes
for k in range(5):
    st = 12.25 + k * 1.0
    a = int(st * SR)
    n = int(0.6 * SR)
    tt = np.arange(n) / SR
    beat = np.sin(2 * np.pi * 64 * tt) * np.exp(-tt * 9) * np.minimum(1, tt / 0.01)
    sig = np.zeros(N)
    sig[a:a + n] = beat
    add(sig, 0, 0.16)
    click(12.75 + k * 1.0, gain=0.03, tone=2600, decay=120, pan=0.35)
bell(659.25, 13.6, dur=1.8, gain=0.06, pan=-0.35, bright=0.4)
bell(880.0, 14.3, dur=1.8, gain=0.05, pan=-0.45, bright=0.4)

# 6. Closing 17 to 20 s: resolve chord, then air
for f, g in ((261.63, 0.05), (392.0, 0.035), (493.88, 0.022), (659.25, 0.02)):
    a = int(17.0 * SR)
    n = N - a
    tt = np.arange(n) / SR
    s = np.sin(2 * np.pi * f * tt) * np.minimum(1, tt / 0.9) * np.exp(-tt * 0.35)
    sig = np.zeros(N)
    sig[a:] = s
    add(sig, 0, g)

# master: gentle tanh, fade out, normalise to -3 dBFS peak
master_fade = env(0, 20.0, 0.25, 0.9)
L = np.tanh(L * 1.4) * master_fade
R = np.tanh(R * 1.4) * master_fade
peak = max(np.abs(L).max(), np.abs(R).max())
L, R = L / peak * 0.7, R / peak * 0.7
pcm = (np.stack([L, R], 1) * 32767).astype(np.int16)
with wave.open("public/score.wav", "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print("score written", pcm.shape)
