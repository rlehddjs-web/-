"""Write ep03_jang.json (장영실이 사라진 날). Sets: palace courtyard at 0, workshop x=40, water clock x=-40,
night observatory x=-80, jail x=80, road x=120."""
import json

W = json.load(open('audio/ep03/words.json'))['words']
SHOUT = 4.8                                    # the minister's line is mixed in the bed at this time
chars, props, scatter, fx, shots, overlays = [], [], [], [], [], []
def ch(id, puppet, pos, h=1.75, **kw): chars.append(dict(id=id, puppet=f'puppets/{puppet}', pos=pos, height=h, **kw))
def pr(type, pos, **kw): props.append(dict(type=type, pos=pos, **kw))
def shot(start, **kw): shots.append(dict(start=start, **kw))
def act(at, who, **kw): return dict(at=at, who=who, **kw)
def ov(t0, text, **kw): overlays.append(dict(t0=t0, text=text, **kw))
ROOF, BAND, STONE = 'textures/roof.png', 'textures/dancheong.png', 'textures/bakseok.png'

def palace(x0, z0=-10, w=12):
    pr('hall', [x0, 0, z0], size=[w, 3.4, 5], roofTexture=ROOF, band=BAND, base=STONE)
    pr('patch', [x0, 0, -3], size=[34, 26], texture=STONE, repeat=[9, 7], tint='#eeeae4')
    for x in (-15, 15): pr('wall', [x0 + x, 0, -6], size=[0.6, 2.6, 18], texture='textures/stone.png', repeat=[6, 1])
    for x in (-11, -9, 9, 11): pr('flag', [x0 + x, 0, -7.5], h=3.6, color='#c0392b' if x < 0 else '#2c4a7a', stripe='#f1c40f')
    for x in (-13, 13): pr('pine', [x0 + x, 0, -13], scale=1.2, texture='textures/bark.png')

# ---------------------------------------------------------------- courtyard (0): the palanquin
palace(0)
pr('gama', [0, 0, 0], side=-1, roofTexture=ROOF, band=BAND,
   anim=[dict(t='w:3', dt=0.05, pos=[-0.18, -0.5, 0], rot=[0, 0, -24], over=0.22, ease='in'), dict(t='w:3', dt=0.3, pos=[-0.22, -0.55, 0], rot=[0, 0, -20], over=0.15)])
pr('gama', [0, 0, 0], side=1, roofTexture=ROOF, band=BAND,
   anim=[dict(t='w:3', dt=0.05, pos=[0.18, -0.5, 0], rot=[0, 0, 26], over=0.22, ease='in'), dict(t='w:3', dt=0.3, pos=[0.22, -0.55, 0], rot=[0, 0, 22], over=0.15)])
ch('b1', 'soldier', [-2.25, 0, 0.75], h=1.65, face='nervous')
ch('b2', 'soldier', [-2.25, 0, -0.75], h=1.65, face='nervous')
ch('b3', 'soldier', [2.25, 0, 0.75], h=1.65, face='nervous', flip=True)
ch('b4', 'soldier', [2.25, 0, -0.75], h=1.65, face='nervous', flip=True)
ch('sejong', 'sejong', [-4.0, 0, -2.8], h=1.7, face='neutral')
ch('jang', 'jang', [-1.6, 0, -3.2], h=1.72, face='neutral')
ch('m1', 'minister', [3.6, 0, -1.6], h=1.7, face='furious', flip=True)
ch('m2', 'minister', [4.9, 0, -2.6], h=1.66, face='shocked', flip=True)
B = ['b1', 'b2', 'b3', 'b4']

shot('w:0', target='b1', headWidth=0.4, yaw=-24, pitch=4, zoom=5, frameX=0.12,
     actions=[act(0, b, pose={'armL': 25, 'armR': -25}) for b in B])
shot('w:3', anchor=[0, 1.1, 0], distance=7.2, yaw=4, pitch=10, zoom=-4, out='cut',
     actions=[act(0.08, b, face='shocked', hop=0.35, hopDur=0.4) for b in B] + [act(0.6, 'b1', face='earscover'), act(0.6, 'b3', face='shocked', shake=0.8)])
fx.append(dict(type='boom', t='w:3', dt=0.22, pos=[0, 0.3, 0], size=0.8, fire=False, flash=False, debris=22, debrisColor='#8a5a32', smoke=10, smokeColor='#cbb89a', smokeA=0.6, life=1.4, shakeAmp=0.16, shakeDur=0.5))
ov('w:3', '우지끈!', dur=1.4, y=430, size=120, rot=-7, color='#ffd75e')
overlays.append(dict(type='lines', t0='w:3', dur=0.6, color='rgba(255,255,255,0.8)', inner=0.3))
shot('w:5', target='m1', headWidth=0.3, yaw=16, pitch=4, zoom=6, frameX=-0.08,
     actions=[act(0, 'm1', face='shocked'), act(0, 'm2', face='shocked'), act(SHOUT - W[5]['t0'], 'm1', face='furious', hop=0.25, pose={'armR': -140, 'armL': 60}), act(SHOUT - W[5]['t0'] + 0.1, 'm2', face='furious', shake=1.0)])
ov(SHOUT - 0.05, '누가 만든 거야!', t1='w:8', y=400, size=96, color='#ff7b5c')
fx.append(dict(type='shake', t=SHOUT, dur=0.4, amp=0.05))
shot('w:8', target='jang', headWidth=0.3, yaw=-14, pitch=4, zoom=7, frameX=0.1,
     actions=[act(0, 'jang', face='nervous', shake=2.2), act(0.6, 'sejong', face='sad'), act(1.4, 'sejong', face='happy', pose={'armR': -70})])
ov('w:9', '💧', dur=0.01, y=0)  # placeholder removed below

# ---------------------------------------------------------------- workshop (40): the servant
X = 40
pr('patch', [X, 0, -2], size=[24, 18], texture='textures/dirt_pale.png', repeat=[6, 5], tint='#eadcc4')
pr('choga', [X - 1.5, 0, -6.5], size=[5.4, 2.4, 3.4], roofTexture='textures/thatch.png')
pr('choga', [X + 6, 0, -8], size=[4.2, 2.2, 3], roofTexture='textures/thatch.png')
pr('bench', [X + 1.2, 0, -0.9], size=[2.0, 0.85, 0.8])
pr('gear', [X + 0.8, 1.22, -0.85], r=0.24, spin=2.5)
pr('gear', [X + 1.4, 1.12, -0.95], r=0.14, color='#8a5a32', spin=-4.3)
pr('gear', [X + 1.75, 1.3, -0.8], r=0.3, spin=1.8, t0='w:18', anim=[dict(t='w:18', pos=[0, -0.5, 0], scale=0.2, over=0.01), dict(t='w:18', dt=0.05, pos=[0, 0, 0], scale=1, over=0.35, ease='out')])
pr('logs', [X - 2.4, 0, -2.2]); pr('crate', [X + 3.2, 0, -2.6], size=0.8, texture='textures/wood.png'); pr('barrel', [X - 3.4, 0, -3.4])
pr('fence', [X - 4.5, 0, -4.4], w=4); pr('fence', [X + 4.6, 0, -4.8], w=4); pr('bale', [X + 3.6, 0, -4.2], n=3)
for x in (-9, -6, 7, 10): pr('pine', [X + x, 0, -12], scale=1.2, texture='textures/bark.png')
scatter.append(dict(type='grass', area=[X - 12, -12, X + 12, 6], n=90, seed='ws', scale=0.26, avoid=[[X - 4, -4, X + 4, 4]], color='#6f8f45'))
ch('nobi', 'nobi', [X - 0.2, 0, 0.1], h=1.66, face='concentrating')
shot('w:14', target='nobi', headWidth=0.28, yaw=-16, pitch=6, zoom=6, frameX=0.1,
     actions=[act(0, 'nobi', pose={'armR': -40, 'armL': 30}), act(0.4, 'nobi', pose={'armR': -70}, shake=1.4)])
fx.append(dict(type='stars', t0='w:18', t1='w:22', pos=[X + 1.75, 1.3, -0.8], r=0.5, n=5, size=0.18))
shot('w:18', anchor=[X + 1.0, 1.15, -0.6], distance=3.4, yaw=-8, pitch=10, zoom=5,
     actions=[act(0.1, 'nobi', face='happy', hop=0.2)])
shot('w:22', anchor=[X + 0.8, 1.3, 0], distance=7.5, yaw=10, pitch=6, zoom=4,
     actions=[act(0, 'sejong', to=[X + 4.4, 0, 0.6], over=0.01, flip=True, face='happy'), act(0.02, 'sejong', to=[X + 2.2, 0, 0.5], walk=True, over=0.9),
              act(0, 'm1', to=[X + 5.6, 0, -0.2], over=0.01, face='suspicious'), act(0.05, 'm1', to=[X + 3.5, 0, -0.3], walk=True, over=0.9),
              act(0.5, 'nobi', face='shocked', hop=0.3), act(1.0, 'nobi', face='curious'), act(1.0, 'sejong', pose={'armR': -120})])

# ---------------------------------------------------------------- water clock (-40)
C = -40
palace(C, z0=-17, w=14)
pr('clocktower', [C - 1, 0, -3.5], texture='textures/wood.png')
pr('doll', [C + 0.55, 2.8, -2.55], scale=1.3, color='#2c4a7a',
   anim=[dict(t='w:28', rot=[0, 0, 55], over=0.5), dict(t='w:30', dt=-0.08, rot=[0, 0, -12], over=0.08, ease='in'), dict(t='w:30', dt=0.3, rot=[0, 0, 0], over=0.3)])
pr('bell', [C + 1.15, 3.1, -2.55], scale=1.2,
   anim=[dict(t='w:30', rot=[0, 0, 22], over=0.06), dict(t='w:30', dt=0.08, rot=[0, 0, -16], over=0.15), dict(t='w:30', dt=0.25, rot=[0, 0, 9], over=0.15), dict(t='w:30', dt=0.42, rot=[0, 0, 0], over=0.25)])
shot('w:26', anchor=[C + 0.2, 2.2, -2.6], distance=6.5, yaw=6, pitch=6, zoom=5,
     actions=[act(0, 'jang', to=[C - 3.6, 0, -1.0], over=0.01, face='proud'), act(0, 'sejong', to=[C + 3.4, 0, -0.6], over=0.01, flip=True, face='neutral'),
              act(0, 'm1', to=[C + 4.7, 0, -1.3], over=0.01, face='suspicious')])
shot('w:30', anchor=[C + 0.9, 2.95, -2.55], distance=2.6, yaw=-6, pitch=2, zoom=6, out='cut')
ov('w:30', '땡!', dur=1.0, x=0.7, y=520, size=150, rot=10, color='#ffd75e')
overlays.append(dict(type='lines', t0='w:30', dur=0.5, color='rgba(255,255,255,0.7)', inner=0.35, cx=0.55, cy=0.45))
fx.append(dict(type='shake', t='w:30', dur=0.35, amp=0.04))
shot('w:31', anchor=[C + 4.0, 1.4, -0.9], distance=4.4, yaw=-10, pitch=4, zoom=5,
     actions=[act(0, 'sejong', face='amazed', hop=0.25), act(0.15, 'm1', face='amazed', hop=0.2)])

# ---------------------------------------------------------------- night observatory (-80)
N = -80
palace(N, z0=-12, w=10)
pr('armillary', [N, 0, -2.2], scale=1.5, anim=[dict(t='w:33', rot=[0, 0, 0], over=0.01), dict(t='w:34', rot=[0, 160, 0], over=3.0, ease='linear')])
pr('torch', [N - 3.2, 0, -1.2], h=2.0, light=5); pr('torch', [N + 3.2, 0, -1.2], h=2.0, light=5)
shot('w:34', anchor=[N - 0.3, 1.6, -1.6], distance=6.0, yaw=-8, pitch=6, zoom=5,
     actions=[act(0, 'jang', to=[N - 2.0, 0, -0.8], over=0.01, face='concentrating', pose={'armR': -110}), act(0, 'sejong', to=[N + 2.1, 0, -0.6], over=0.01, flip=True, face='amazed')])
fx.append(dict(type='stars', t0='w:34', t1='w:39', pos=[N, 2.25, -2.2], r=1.6, n=7, size=0.2))

# ---------------------------------------------------------------- promotion (courtyard)
shot('w:39', target='jang', headWidth=0.27, yaw=10, pitch=4, zoom=7,
     actions=[act(0, 'jang', to=[-0.4, 0, 1.8], over=0.01, face='proud', pose={'armR': -150, 'armL': 150}), act(0.05, 'jang', hop=0.3), act(0.7, 'jang', hop=0.3),
              act(0, 'sejong', to=[-2.2, 0, 1.2], over=0.01, flip=False, face='happy', pose={'armR': 0}), act(0, 'm1', to=[1.7, 0, 1.0], over=0.01, flip=True, face='smug'),
              act(0, 'm2', to=[2.9, 0, 0.4], over=0.01, face='suspicious')])
ov('w:41', '벼슬 UP!', dur=1.6, y=330, size=100, color='#ffd75e')
# back to the broken palanquin
shot('w:44', anchor=[0, 0.9, 0], distance=6.5, yaw=-6, pitch=14, zoom=4,
     actions=[act(0, 'jang', to=[-1.6, 0, 1.8], over=0.01, face='shocked', pose={'armR': -40, 'armL': 40}, shake=1.2), act(0, 'm1', face='furious', to=[2.0, 0, 1.6], over=0.01),
              act(0, 'sejong', to=[-3.6, 0, 1.0], over=0.01, face='shocked'), act(0, 'm2', to=[3.3, 0, 0.8], over=0.01, face='furious')])
ov('w:45', '1442년', dur=1.8, y=300, size=90, color='#ffffff')

# ---------------------------------------------------------------- jail (80)
J = 80
pr('patch', [J, 0, -2], size=[20, 16], texture='textures/dirt_pale.png', repeat=[5, 4], tint='#d9cbb4')
pr('wall', [J, 0, -6.5], size=[16, 3.0, 0.6], texture='textures/stone.png', repeat=[5, 1])
pr('jail', [J, 0, -3], size=[2.6, 2.4, 2])
pr('jaildoor', [J - 1.05, 0, -2.0], w=2.1, h=2.3, anim=[dict(t='w:46', rot=[0, -100, 0], over=0.01), dict(t='w:51', dt=-0.15, rot=[0, 0, 0], over=0.18, ease='in')])
pr('torch', [J - 3.0, 0, -2.2], h=2.0, light=4); pr('torch', [J + 3.0, 0, -2.2], h=2.0, light=4)
pr('bale', [J + 4.2, 0, -4.4], n=2); pr('barrel', [J - 4.6, 0, -4.2])
ch('g1', 'soldier', [J - 2.0, 0, -0.4], h=1.68, face='shouting', hold={'type': 'paddle', 'arm': 'armR'})
ch('g2', 'soldier', [J + 2.0, 0, -0.4], h=1.68, face='shouting', hold={'type': 'paddle', 'arm': 'armR'}, flip=True)
shot('w:46', anchor=[J, 1.3, -2.2], distance=7.6, yaw=0, pitch=6, zoom=4,
     actions=[act(0, 'jang', to=[J, 0, -0.2], over=0.01, face='crying'), act(0.05, 'jang', to=[J, 0, -3.2], over=0.9, walk=True),
              act(0, 'g1', to=[J - 0.8, 0, -0.6], over=0.5, walk=True), act(0, 'g2', to=[J + 0.8, 0, -0.6], over=0.5, walk=True)])
fx.append(dict(type='shake', t='w:51', dt=0.03, dur=0.35, amp=0.07))
ov('w:51', '쾅!', dur=0.8, x=0.3, y=520, size=120, rot=-8, color='#ffffff')
shot('w:52', target='g1', headWidth=0.28, yaw=14, pitch=4, zoom=5, frameX=-0.1,
     actions=[act(0, 'g1', face='shouting', pose={'armR': -150, 'grip': 20}, ease=0.15), act(0.6, 'g1', pose={'armR': -165}, shake=0.5)])
ov('w:53', '곤장 100대', t1='w:56', y=330, size=110, color='#ff5a4a')
# king takes twenty off
shot('w:56', target='sejong', headWidth=0.3, yaw=-12, pitch=4, zoom=6,
     actions=[act(0, 'sejong', to=[J + 4.2, 0, 0.4], over=0.01, flip=True, face='sad'), act(0.3, 'sejong', pose={'armR': -150}, ease=0.2)])
ov('w:57', '-20', t1='w:61', x=0.72, y=440, size=130, rot=8, color='#7fe0ff')
ov('w:58', '100 → 80', t1='w:61', y=320, size=90, color='#ffd75e')
shot('w:61', target='jang', headWidth=0.3, yaw=6, pitch=4, zoom=6,
     actions=[act(0, 'jang', face='crying', shake=1.5)])
ov('w:61', '벼슬 ✕', t1='w:64', y=330, size=100, color='#ff5a4a')

# ---------------------------------------------------------------- the road (120): he walks away
R = 120
pr('patch', [R, 0, -8], size=[3.2, 30], texture='textures/dirt_pale.png', repeat=[1, 8], tint='#e4d4b8')
for i, z in enumerate(range(2, -26, -4)):
    for sx in (-1, 1): pr('pine', [R + sx * (3.2 + (i % 2) * 1.2), 0, z], scale=1.1 + 0.1 * (i % 3), texture='textures/bark.png')
scatter.append(dict(type='grass', area=[R - 14, -28, R + 14, 6], n=160, seed='rd', scale=0.28, avoid=[[R - 1.8, -28, R + 1.8, 6]], color='#6f8f45'))
shot('w:64', anchor=[R, 1.2, -3], distance=8, yaw=0, pitch=6, zoom=3,
     actions=[act(0, 'nobi', to=[R, 0, 0.5], over=0.01, face='neutral'), act(0.05, 'nobi', to=[R, 0, -15], walk=True, over=7.5)])
overlays.append(dict(type='book', t0='w:70', t1='w:74', dt=0, y=900, flips=[0.25, 0.7, 1.15]))
# the king left alone
shot('w:74', target='sejong', headWidth=0.28, yaw=10, pitch=4, zoom=5,
     actions=[act(0, 'sejong', to=[-0.8, 0, 1.6], over=0.01, flip=False, face='sad', pose={'armR': 0}), act(0, 'm1', to=[1.6, 0, 0.8], over=0.01, face='suspicious'),
              act(0, 'jang', to=[-40, 0, 30], over=0.01)])
ov('w:76', '?', dur=2.0, x=0.75, y=520, size=150, color='#ffffff')
# reveal
shot('w:80', target='jang', headWidth=0.36, yaw=-6, pitch=4, zoom=6,
     actions=[act(0, 'jang', to=[0.6, 0, 2.6], over=0.01, face='neutral', pose={'armR': 0, 'armL': 0}), act(0.92, 'jang', face='proud', hop=0.2)])
ov('w:83', '장영실', t1=99, y=330, size=150, color='#ffd75e')
ov('w:83', '蔣英實', t1=99, y=470, size=70, color='#ffffff')
overlays[:] = [o for o in overlays if o.get('text') != '💧']

END = round(W[-1]['t1'] + 2.2, 2)
spec = {
    'fps': 30,
    'audio': {'voice': 'audio/ep03/voice.mp3', 'music': 'audio/ep03/bed.wav', 'musicDb': 0},
    'words': 'audio/ep03/words.json', 'captions': {'wordsPer': 1}, 'font': 'fonts/NanumSquareRoundEB.ttf',
    'moods': {
        'day': {'sun': {'azimuth': 30, 'elevation': 52, 'color': '#fff0d6', 'intensity': 3.1}, 'sky': {'top': '#5f9ae8', 'horizon': '#f6d7b0'}, 'fill': {'sky': '#a2b4ff', 'ground': '#6a3f3a', 'intensity': 1.1}, 'exposure': 1.1},
        'night': {'sun': {'azimuth': -40, 'elevation': 45, 'color': '#b8c8ff', 'intensity': 2.4}, 'sky': {'top': '#1c2c78', 'horizon': '#5a62b8'}, 'fill': {'sky': '#7a8ae8', 'ground': '#3a2a4e', 'intensity': 1.6}, 'exposure': 1.6},
        'dusk': {'sun': {'azimuth': -70, 'elevation': 14, 'color': '#ffb07a', 'intensity': 2.6}, 'sky': {'top': '#5a5aa8', 'horizon': '#f59a6e'}, 'fill': {'sky': '#9a92d8', 'ground': '#5a2f35', 'intensity': 1.1}, 'exposure': 1.2},
    },
    'lighting': [{'t': 0, 'mood': 'day'}, {'t': 'w:34', 'mood': 'night', 'fade': 0.01}, {'t': 'w:39', 'mood': 'day', 'fade': 0.01},
                 {'t': 'w:64', 'mood': 'dusk', 'fade': 0.01}, {'t': 'w:80', 'mood': 'day', 'fade': 0.01}],
    'ground': {'texture': 'textures/grass.png', 'repeat': [120, 120], 'tint': '#c4d2a6'},
    'backdrop': {'image': 'bg/palace_mtn.png', 'blur': 2},
    'ink': {'set': 5},
    'characters': chars, 'props': props, 'scatter': scatter, 'fx': fx, 'overlays': overlays, 'shots': shots,
    'end': END,
}
json.dump(spec, open('ep03_jang.json', 'w'), ensure_ascii=False, indent=1)
prev = dict(spec); prev.pop('audio'); json.dump(prev, open('ep03_preview.json', 'w'), ensure_ascii=False)
print(len(chars), 'chars', len(props), 'props', len(shots), 'shots', 'end', END)
