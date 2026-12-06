"""Write ep02_chakho.json (착호갑사). Positions: training ground at the origin, village at x=40, forest clearing at x=-40."""
import json, math, random

W = json.load(open('audio/ep02/words.json'))['words']
CX, CZ = -40.0, -4.0                 # forest clearing centre
VX = 40.0                            # village centre x

chars, props, scatter, fx, shots, overlays = [], [], [], [], [], []
def ch(id, puppet, pos, h=1.75, **kw): chars.append(dict(id=id, puppet=f'puppets/{puppet}', pos=pos, height=h, **kw))
def pr(type, pos, **kw): props.append(dict(type=type, pos=pos, **kw))
def shot(start, **kw): shots.append(dict(start=start, **kw))
def act(at, who, **kw): return dict(at=at, who=who, **kw)

# ---------------------------------------------------------------- training ground (day)
ch('t1', 'chakho', [-1.9, 0, 0.2], face='determined')
ch('t2', 'chakho', [0.0, 0, 0.0], face='determined', hold={'type': 'bow', 'arm': 'armL'})
ch('t3', 'chakho', [1.9, 0, 0.2], face='determined', hold='spear')
ch('exam', 'commander', [0.9, 0, -3.2], h=1.8, face='neutral')
pr('patch', [0, 0, 1], size=[44, 34], texture='textures/dirt_pale.png', repeat=[11, 9], tint='#f2e6d0')
pr('wall', [0, 0, -11], size=[30, 3.2, 1.0], texture='textures/stone.png', repeat=[9, 1])
pr('pavilion', [0, 3.2, -11], size=[6, 1.8, 3], roofTexture='textures/roof.png')
for x in (-9, -4.5, 4.5, 9): pr('flag', [x, 0, -8.5], h=3.6, color='#c0392b', stripe='#f1c40f')
pr('target', [6.2, 0, -4.2], r=0.65); pr('target', [8.0, 0, -6.5], r=0.6); pr('target', [4.4, 0, -7.4], r=0.55)
pr('rack', [-4.6, 0, -4.8], w=2.4, n=7); pr('rack', [-7.5, 0, -5.4], w=2.0, n=5)
pr('rock', [-4.0, 0, -1.8], scale=0.55); pr('rock', [-4.8, 0, -2.4], scale=0.45); pr('rock', [-3.4, 0, -2.7], scale=0.4)
pr('crate', [0.9, 0, -4.4], size=[1.6, 0.8, 0.8], texture='textures/wood.png')
pr('barrel', [2.6, 0, -4.6]); pr('barrel', [3.2, 0, -5.1]); pr('bale', [-2.4, 0, -6.0], n=3)
pr('tent', [-8.5, 0, -2.0], size=[3.2, 2.4, 3.4], stripe='#c0392b'); pr('tent', [9.5, 0, -1.5], size=[3.2, 2.4, 3.4], stripe='#c0392b')
for x in (-12, -10.5, 11, 12.5): pr('pine', [x, 0, -13 - (x % 3)], scale=1.1)
scatter.append(dict(type='grass', area=[-14, -10, 14, 6], n=110, seed='trg', scale=0.26, avoid=[[-6, -6, 7, 3]], color='#6f8f45'))

# ---------------------------------------------------------------- village (dusk)
ch('v1', 'villager', [VX, 0, -2.4], h=1.65, face='worried')
ch('v2', 'villager', [VX + 1.7, 0, -3.0], h=1.6, face='worried', flip=True)
ch('v3', 'villager', [VX - 2.2, 0, -3.4], h=1.6, face='worried')
pr('patch', [VX, 0, -4], size=[22, 18], texture='textures/dirt_pale.png', repeat=[6, 5], tint='#eadcc4')
pr('choga', [VX - 4.2, 0, -7.0], size=[4.2, 2.2, 3.2], roofTexture='textures/thatch.png')
pr('choga', [VX + 4.0, 0, -7.4], size=[4.4, 2.3, 3.2], roofTexture='textures/thatch.png')
pr('choga', [VX + 0.2, 0, -12.0], size=[5.2, 2.4, 3.4], roofTexture='textures/thatch.png')
pr('choga', [VX - 8.0, 0, -12.5], size=[4.0, 2.2, 3.0], roofTexture='textures/thatch.png')
pr('choga', [VX + 8.4, 0, -12.0], size=[4.0, 2.2, 3.0], roofTexture='textures/thatch.png')
pr('fence', [VX - 4.2, 0, -4.6], w=5); pr('fence', [VX + 4.0, 0, -5.0], w=5)
pr('bale', [VX - 2.0, 0, -5.4], n=3); pr('logs', [VX + 2.4, 0, -5.6]); pr('barrel', [VX + 6.4, 0, -5.2]); pr('crate', [VX - 6.6, 0, -5.0], size=0.7, texture='textures/wood.png')
for i, (x, z, a) in enumerate([(-0.8, 0.8, 20), (0.5, 2.0, 10), (-0.6, 3.3, 25), (0.6, 4.6, 12)]): pr('footprint', [VX + x, 0, z], size=0.95, angle=a)
for x in (-12, -9, -4, 3, 7, 11, 13): pr('pine', [VX + x, 0, -17 - (abs(x) % 4)], scale=1.2)
scatter.append(dict(type='grass', area=[VX - 14, -16, VX + 14, 8], n=120, seed='vil', scale=0.26, avoid=[[VX - 7, -9, VX + 7, 6]], color='#6f8f45'))
scatter.append(dict(type='rock', area=[VX - 12, -10, VX + 12, 6], n=18, seed='vilr', scale=0.25, avoid=[[VX - 3, -4, VX + 3, 6]]))

# ---------------------------------------------------------------- forest clearing (night)
ch('f1', 'chakho', [CX + 3.6, 0, 6.5], hold={'type': 'torch', 'arm': 'armL'}, face='determined')
ch('f2', 'chakho', [CX + 2.4, 0, 7.2], hold='spear', face='determined')
ch('f3', 'chakho', [CX + 4.8, 0, 7.6], hold='spear', face='determined')
ch('f4', 'chakho', [CX + 3.6, 0, 8.6], hold={'type': 'torch', 'arm': 'armL'}, face='nervous')
ch('b1', 'chakho', [CX + 5.6, 0, 8.4], hold={'type': 'bow', 'arm': 'armL'}, face='determined')
ch('b2', 'chakho', [CX + 6.6, 0, 7.4], hold={'type': 'bow', 'arm': 'armL'}, face='determined')
ch('tiger', 'tiger', [CX - 1.0, 0, CZ - 9.0], h=1.55, face='grin', flip=False)
pr('patch', [CX, 0, CZ], size=[46, 40], texture='textures/grass.png', repeat=[11, 10], tint='#c9d4b6')
pr('torch', [CX + 2.6, 0, CZ + 2.2], h=2.0, light=7); pr('torch', [CX - 2.8, 0, CZ + 2.8], h=2.0, light=5)
random.seed(7)
for i in range(46):                                    # a ring of pines, open toward the camera (+z)
    a = random.uniform(0, 2 * math.pi); r = random.uniform(8.5, 19)
    x, z = CX + math.cos(a) * r, CZ + math.sin(a) * r
    if z > CZ + 0.5 and abs(x - CX) < 14: continue
    pr('pine', [round(x, 2), 0, round(z, 2)], scale=round(random.uniform(0.9, 1.5), 2), texture='textures/bark.png')
for i in range(22):                                    # bushes closer in
    a = random.uniform(0, 2 * math.pi); r = random.uniform(5.8, 8.5)
    x, z = CX + math.cos(a) * r, CZ + math.sin(a) * r
    if z > CZ + 0.5 and abs(x - CX) < 10: continue
    pr('bush', [round(x, 2), 0, round(z, 2)], scale=round(random.uniform(0.8, 1.3), 2))
for x, z in ((-1.4, -7.3), (0.2, -7.6), (1.4, -7.1)): pr('bush', [CX + x, 0, CZ + z], scale=1.3)     # the bush the eyes hide in
scatter.append(dict(type='grass', area=[CX - 20, CZ - 18, CX + 20, CZ + 16], n=260, seed='forg', scale=0.3, avoid=[[CX - 4, CZ - 3, CX + 5, CZ + 12]], color='#4f7a3a'))
scatter.append(dict(type='rock', area=[CX - 16, CZ - 14, CX + 16, CZ + 12], n=26, seed='forr', scale=0.3, avoid=[[CX - 5, CZ - 4, CX + 6, CZ + 12]]))

# ---------------------------------------------------------------- shots
SP = {'type': 'spear'}
shot('w:0', target='t2', headWidth=0.12, yaw=0, pitch=7, zoom=6, frameY=0.16,
     actions=[act(0, 't1', face='determined'), act(0, 't3', face='determined')])
shot('w:7', target='exam', headWidth=0.24, yaw=-14, pitch=5, zoom=6, actions=[act(0.1, 'exam', face='smirk', pose={'armR': -60})])
shot('w:9', target='t1', headWidth=0.2, yaw=12, pitch=6, zoom=5, frameY=0.05,
     actions=[act(0, 't1', hold='stone', face='nervous', pose={'armR': -165, 'armL': 160}, ease=0.35), act(0.4, 't1', shake=1.4)])
shot('w:13', target='t2', headWidth=0.18, yaw=-10, pitch=5, zoom=4, frameX=-0.12,
     actions=[act(0, 't2', face='shouting', pose={'armL': 70, 'grip': -90}, ease=0.2)])
fx.append(dict(type='arrows', t='w:14', from_=None))
fx[-1] = dict(type='arrows', t='w:14', **{'from': [0.6, 1.25, 0.2], 'to': [6.2, 1.15, -4.1]}, n=3, spread=[0.1, 0.1, 0.1], hitSpread=0.15, dur=0.4, arc=0.25, stagger=0.18, stick=2.5)
shot('w:15', target='t3', headWidth=0.22, yaw=16, pitch=4, zoom=6,
     actions=[act(0, 't3', face='shouting', pose={'armR': -70, 'grip': -75}, ease=0.12, hop=0.25), act(0.35, 't3', pose={'armR': -20, 'grip': -40}, ease=0.15)])
shot('w:17', anchor=[0.2, 1.3, -0.5], distance=7.5, yaw=-6, pitch=8, zoom=4,
     actions=[act(0, 't1', face='proud', pose={'armR': 0, 'armL': 0}, hold=SP), act(0, 't2', face='proud', pose={'armL': 0, 'grip': 0}), act(0, 't3', face='proud', pose={'armR': 0, 'grip': 0}),
              act(0.4, 'exam', face='happy', pose={'armR': -120})])
shot('w:21', anchor=[2.6, 1.3, 0.2], distance=9, yaw=10, pitch=6, zoom=4,      # they march off to the right, toward the mountains
     actions=[act(0, 't1', to=[5.2, 0, 0.6], walk=True, over=2.2), act(0.1, 't2', to=[3.4, 0, 0.2], walk=True, over=2.2), act(0.2, 't3', to=[7.0, 0, 0.4], walk=True, over=2.2),
              act(0, 't1', face='determined'), act(0, 't2', face='determined')])
shot('w:23', target='t3', headWidth=0.26, yaw=-12, pitch=4, zoom=6, actions=[act(0, 't3', face='nervous', pose={'head': 12})])
# village
shot('w:25', anchor=[VX, 1.3, -3], distance=8.5, yaw=6, pitch=8, zoom=5,
     actions=[act(0, 'v1', face='worried'), act(0.3, 'v2', face='whisper'), act(0.5, 'v3', face='worried', shake=0.6)])
shot('w:27', target='v2', headWidth=0.24, yaw=-12, pitch=4, zoom=6, actions=[act(0, 'v2', face='crying', shake=1.2, pose={'armL': 40, 'armR': -40})])
shot('w:30', anchor=[VX - 0.2, 0.2, 1.6], distance=4.6, yaw=8, pitch=58, zoom=6,
     actions=[act(0, 'v1', to=[VX + 1.0, 0, 1.4], over=0.01), act(0.02, 'v1', face='shocked', pose={'armL': 50, 'armR': -50})])
shot('w:36', anchor=[VX - 3.4, 1.3, -4.5], distance=8, yaw=-14, pitch=6, zoom=4,
     actions=[act(0, 'v3', face='crying', to=[VX - 4.2, 0, -5.3], walk=True, over=1.0, flip=True), act(1.0, 'v3', to=[VX - 4.2, 0, -5.9], over=0.3),
              act(0.2, 'v2', face='shocked', to=[VX + 4.0, 0, -5.6], walk=True, over=1.1)])
# forest
shot('w:43', anchor=[CX + 3.6, 1.4, 6.5], distance=9, yaw=34, pitch=6, zoom=3, out='glide',
     actions=[act(0, 'f1', to=[CX + 1.6, 0, CZ + 2.6], walk=True, over=3.2), act(0.15, 'f2', to=[CX + 0.4, 0, CZ + 3.4], walk=True, over=3.2),
              act(0.3, 'f3', to=[CX + 1.6, 0, CZ + 4.4], walk=True, over=3.2), act(0.45, 'f4', to=[CX + 2.8, 0, CZ + 3.6], walk=True, over=3.2),
              act(0.6, 'b1', to=[CX + 3.6, 0, CZ + 2.4], walk=True, over=3.2), act(0.75, 'b2', to=[CX + 3.4, 0, CZ + 4.6], walk=True, over=3.2)])
shot('w:50', target='f4', headWidth=0.3, yaw=8, pitch=3, zoom=8, actions=[act(0, 'f4', face='shocked', pose={'head': -10}, hop=0.12), act(0.1, 'f2', face='nervous')])
fx.append(dict(type='shake', t='w:50', dur=0.3, amp=0.02))
fx.append(dict(type='eyes', t0='w:52', t1='w:56', dt1=0.6, pos=[CX + 0.2, 1.0, CZ - 6.9], gap=0.5, size=0.32, blink=True))
shot('w:51', anchor=[CX + 0.2, 0.9, CZ - 6.6], distance=5.2, yaw=4, pitch=2, zoom=10)
# the prowl: behind the bushes, then out to the left
shot('w:56', anchor=[CX + 0.6, 0.9, CZ + 0.6], distance=10.5, yaw=12, pitch=24, zoom=3,
     actions=[act(0, 'tiger', face='grin', to=[CX - 4.6, 0, CZ - 4.5], walk=True, over=1.1), act(1.1, 'tiger', to=[CX - 4.8, 0, CZ - 0.6], walk=True, over=0.85),
              act(0, 'f2', face='nervous', to=[CX - 0.4, 0, CZ + 0.6], over=0.5), act(0, 'f3', face='nervous', to=[CX - 0.4, 0, CZ + 1.8], over=0.5),
              act(0, 'f1', to=[CX + 0.6, 0, CZ - 0.2], over=0.5), act(0, 'f4', to=[CX + 0.7, 0, CZ + 2.7], over=0.5),
              act(0, 'b1', to=[CX + 2.4, 0, CZ + 0.4], over=0.5), act(0, 'b2', to=[CX + 2.4, 0, CZ + 2.0], over=0.5)])
# pounce
shot('w:62', anchor=[CX - 2.4, 1.1, CZ + 1.1], distance=6.2, yaw=6, pitch=2, zoom=-6, out='cut',
     actions=[act(0, 'tiger', face='roar', flip=True, hop=1.4, hopDur=0.55, to=[CX - 2.3, 0, CZ + 1.1], over=0.55, pose={'body': -14, 'legF1': -40, 'legF2': -30, 'legB1': 35, 'legB2': 40}, ease=0.12),
              act(0.55, 'tiger', pose={'body': 0, 'legF1': 0, 'legF2': 0, 'legB1': 0, 'legB2': 0}, ease=0.15),
              act(0.05, 'f2', face='shocked', hop=0.2), act(0.05, 'f3', face='shocked', hop=0.2), act(0.1, 'f1', face='shocked', shake=0.6), act(0.1, 'f4', face='shocked', shake=0.6)])
fx.append(dict(type='shake', t='w:62', dt=0.55, dur=0.5, amp=0.12))
fx.append(dict(type='boom', t='w:62', dt=0.55, pos=[CX - 2.3, 0, CZ + 1.1], size=0.7, fire=False, flash=False, debris=10, debrisColor='#5a4632', smoke=10, smokeColor='#a89478', smokeA=0.6, life=1.3, shakeAmp=0.06))
overlays.append(dict(type='lines', t0='w:62', dur=0.9, color='rgba(255,255,255,0.8)', inner=0.32))
shot('w:63', target='f2', headWidth=0.27, yaw=14, pitch=4, zoom=6, actions=[act(0, 'f2', face='shouting', pose={'armR': -30, 'grip': -55}), act(0.1, 'f3', face='shouting', pose={'armR': -30, 'grip': -55})])
# brace: spears down toward the tiger, tiger lunges into them and bounces back
shot('w:68', anchor=[CX - 1.2, 1.0, CZ + 1.2], distance=7.5, yaw=-4, pitch=6, zoom=5,
     actions=[act(0, 'f2', face='determined', pose={'armR': -40, 'grip': -62}, ease=0.2), act(0, 'f3', face='determined', pose={'armR': -40, 'grip': -62}, ease=0.2),
              act(0.9, 'tiger', face='roar', to=[CX - 1.6, 0, CZ + 1.1], over=0.3, hop=0.35), act(1.25, 'tiger', face='shocked', to=[CX - 2.9, 0, CZ + 1.0], over=0.35, hop=0.25),
              act(1.2, 'f2', shake=0.4), act(1.2, 'f3', shake=0.4)])
fx.append(dict(type='boom', t='w:68', dt=0.05, pos=[CX - 0.5, 0, CZ + 1.1], size=0.45, fire=False, flash=False, debris=8, debrisColor='#5a4632', smoke=8, smokeColor='#a89478', smokeA=0.55, life=1.1, shake=False))
fx.append(dict(type='shake', t='w:68', dt=1.2, dur=0.3, amp=0.06))
# arrows from behind
shot('w:74', anchor=[CX + 1.0, 1.4, CZ + 1.3], distance=6.5, yaw=48, pitch=8, zoom=4,
     actions=[act(0, 'b1', face='shouting', pose={'armL': 75, 'grip': -90}, ease=0.2), act(0, 'b2', face='shouting', pose={'armL': 75, 'grip': -90}, ease=0.2)])
for k, dt in enumerate((0.25, 0.75)):
    fx.append(dict(type='arrows', t='w:75', dt=dt, **{'from': [CX + 2.4, 1.3, CZ + 1.2], 'to': [CX - 2.9, 0.9, CZ + 1.0]}, n=6, spread=[0.3, 0.3, 0.8], hitSpread=0.5, dur=0.45, arc=0.6, stagger=0.06))
overlays.append(dict(type='lines', t0='w:75', dur=1.3, color='rgba(255,255,255,0.45)', inner=0.42, cx=0.3))
shot('w:78', target='tiger', headWidth=0.2, yaw=6, pitch=3, zoom=6, out='cut',
     actions=[act(0, 'tiger', face='scared', pose={'rot': 12}, ease=0.18), act(0.3, 'tiger', pose={'rot': -10}, ease=0.2), act(0.65, 'tiger', pose={'rot': 8}, ease=0.2),
              act(0.95, 'tiger', pose={'rot': -6}, ease=0.2)])
fx.append(dict(type='stars', t0='w:79', t1='w:82', dt1=0.0, who='tiger', n=5, size=0.24, up=0.3))
shot('w:81', anchor=[CX - 2.9, 0.9, CZ + 1.0], distance=7.0, yaw=10, pitch=10, zoom=-3, out='cut',
     actions=[act(0, 'tiger', face='scared', pose={'rot': 180, 'lift': 1.5}, ease=0.22),
              act(0.25, 'f2', face='shocked', hop=0.3), act(0.25, 'f3', face='shocked', hop=0.3), act(0.3, 'b1', face='shocked', hop=0.25)])
fx.append(dict(type='boom', t='w:81', dt=0.18, pos=[CX - 2.9, 0, CZ + 1.0], size=1.0, fire=False, flash=False, debris=16, debrisColor='#5a4632', smoke=14, smokeColor='#a89478', smokeA=0.7, life=1.6, shakeAmp=0.2, shakeDur=0.6))
overlays.append(dict(type='lines', t0='w:81', dt=0.0, dur=0.6, color='rgba(255,240,200,0.85)', inner=0.28))
# morning: villagers sleep, reward at the training ground
shot('w:82', anchor=[VX, 0.5, -3.2], distance=6.0, yaw=-6, pitch=24, zoom=4,
     actions=[act(0, 'v1', face='happy', to=[VX + 0.9, 0, -2.7], over=0.01, flip=False, pose={'rot': 90, 'lift': 0.3}, ease=0.01),
              act(0, 'v2', face='happy', to=[VX - 0.9, 0, -3.7], over=0.01, flip=False, pose={'rot': -90, 'lift': 0.3}, ease=0.01),
              act(0, 'v3', face='happy', to=[VX + 2.6, 0, -4.6], over=0.01, flip=True), act(0.3, 'v3', hop=0.2, pose={'armL': 150, 'armR': -150})])
overlays.append(dict(t0='w:84', dur=2.2, text='Zzz…', y=520, size=80, color='#ffffff'))
shot('w:88', anchor=[0.5, 1.3, -1.6], distance=6.8, yaw=8, pitch=6, zoom=5,
     actions=[act(0, 't1', to=[-0.6, 0, -1.4], over=0.01), act(0.02, 't1', face='proud', hop=0.3, pose={'armL': 130, 'armR': 0}, hold=None),
              act(0, 'exam', to=[1.4, 0, -2.0], over=0.01), act(0.02, 'exam', face='happy', pose={'armR': -95}),
              act(0, 't2', to=[-2.4, 0, -2.6], over=0.01), act(0, 't3', to=[3.0, 0, -2.8], over=0.01), act(0.05, 't2', face='happy'), act(0.05, 't3', face='happy')])
shot('w:94', target='t1', headWidth=0.27, yaw=-10, pitch=5, zoom=7, actions=[act(0, 't1', face='proud', hop=0.25, pose={'armL': 150, 'armR': -150}), act(0.5, 't1', hop=0.25)])
overlays.append(dict(t0='w:96', dur=1.4, text='벼슬 UP!', y=330, size=86, color='#ffd75e'))
# reveal (day, forest clearing)
shot('w:98', target='tiger', headWidth=0.22, yaw=-12, pitch=8, zoom=6,
     actions=[act(0, 'tiger', face='scared')])
fx.append(dict(type='stars', t0='w:98', t1='w:109', dt1=3.0, who='tiger', n=5, size=0.24, up=-0.9))
overlays.append(dict(t0='w:102', dur=1.0, text='호랑이', y=300, size=96, color='#ff9a2e'))
shot('w:103', anchor=[CX - 1.2, 1.3, CZ + 1.6], distance=9.5, yaw=4, pitch=8, zoom=5,
     actions=[act(0, 'f1', face='proud', to=[CX - 1.4, 0, CZ + 2.6], over=0.01, hold=SP, pose={'armR': 0, 'grip': 0}), act(0, 'f2', face='proud', to=[CX + 0.2, 0, CZ + 2.4], over=0.01, pose={'armR': 0, 'grip': 0}),
              act(0, 'f3', face='proud', to=[CX - 3.0, 0, CZ + 2.3], over=0.01, pose={'armR': 0, 'grip': 0}), act(0, 'f4', face='proud', to=[CX + 1.7, 0, CZ + 2.0], over=0.01, hold=SP, pose={'armL': 0}),
              act(0, 'b1', face='happy', to=[CX - 4.4, 0, CZ + 1.6], over=0.01, pose={'armL': 0, 'grip': 0}), act(0, 'b2', face='happy', to=[CX + 3.1, 0, CZ + 1.5], over=0.01, pose={'armL': 0, 'grip': 0}),
              act(0.1, 'f2', hop=0.25), act(0.3, 'f1', hop=0.25), act(0.5, 'f3', hop=0.25), act(0.7, 'f4', hop=0.25)])
overlays.append(dict(t0='w:109', dur=3.2, text='착호갑사', y=300, size=110, color='#ffd75e'))
overlays.append(dict(t0='w:109', dur=3.2, text='捉虎甲士', y=420, size=60, color='#ffffff'))
overlays.append(dict(t0='w:0', t1='w:6', text='조선 초', y=300, size=84))
overlays.append(dict(type='vignette', t0='w:43', t1='w:62', a=0.55))

spec = {
    'fps': 30,
    'audio': {'voice': 'audio/ep02/voice.mp3', 'music': 'audio/ep02/bed.wav', 'musicDb': 0},
    'words': 'audio/ep02/words.json', 'captions': {'wordsPer': 1}, 'font': 'fonts/NanumSquareRoundEB.ttf',
    'moods': {
        'day': {'sun': {'azimuth': 35, 'elevation': 48, 'color': '#ffe0b5', 'intensity': 2.9}, 'sky': {'top': '#5f86d8', 'horizon': '#f2b98a'}, 'fill': {'sky': '#8ea2ff', 'ground': '#5a2f35', 'intensity': 0.9}},
        'dusk': {'sun': {'azimuth': -60, 'elevation': 14, 'color': '#ffb07a', 'intensity': 2.4}, 'sky': {'top': '#4a4f9a', 'horizon': '#f08a6a'}, 'fill': {'sky': '#8a86d0', 'ground': '#5a2f35', 'intensity': 1.0}, 'exposure': 1.15},
        'night': {'sun': {'azimuth': -40, 'elevation': 40, 'color': '#a9bcff', 'intensity': 2.0}, 'sky': {'top': '#141d52', 'horizon': '#4a4c96'}, 'fill': {'sky': '#5f6fd0', 'ground': '#3a2236', 'intensity': 1.6}, 'exposure': 1.7},
        'morning': {'sun': {'azimuth': 20, 'elevation': 62, 'color': '#fff1d6', 'intensity': 3.4}, 'sky': {'top': '#5f9ae8', 'horizon': '#f7d6a8'}, 'fill': {'sky': '#a8b8ff', 'ground': '#6a4a3a', 'intensity': 1.6}, 'exposure': 1.45},
    },
    'lighting': [{'t': 0, 'mood': 'day'}, {'t': 'w:25', 'mood': 'dusk', 'fade': 0.3}, {'t': 'w:43', 'mood': 'night', 'fade': 0.5}, {'t': 'w:82', 'mood': 'day', 'fade': 0.6}, {'t': 'w:98', 'mood': 'morning', 'fade': 0.01}],
    'ground': {'texture': 'textures/grass.png', 'repeat': [120, 120], 'tint': '#c4d2a6'},
    'backdrop': {'image': 'bg/mountains.png', 'blur': 2},
    'ink': {'set': 5},
    'characters': chars, 'props': props, 'scatter': scatter, 'fx': fx, 'overlays': overlays, 'shots': shots,
    'end': round(W[-1]['t1'] + 2.4, 2),
}
json.dump(spec, open('ep02_chakho.json', 'w'), ensure_ascii=False, indent=1)
prev = dict(spec); prev.pop('audio'); json.dump(prev, open('ep02_preview.json', 'w'), ensure_ascii=False)
print(len(chars), 'chars', len(props), 'props', len(shots), 'shots', 'end', spec['end'])
