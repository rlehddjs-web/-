"""words.json from a whisper word list (json [[w,t0,t1],...]) + script.txt, aligned by characters."""
import json, re, sys, difflib
wh = json.load(open(sys.argv[1])); script = open(sys.argv[2]).read().split(); out_path = sys.argv[3]; dur = float(sys.argv[4])
clean = lambda s: re.sub(r'[^0-9가-힣]', '', s)
wc, wt = [], []
for w, a, b in wh:
    c = clean(w); n = len(c)
    if not n: continue
    a2 = max(a, b - 0.17 * n)
    for i, ch in enumerate(c): wc.append(ch); wt.append((a2 + (b - a2) * i / n, a2 + (b - a2) * (i + 1) / n))
sc, own = [], []
for k, w in enumerate(script):
    for ch in clean(w): sc.append(ch); own.append(k)
ct = [None] * len(sc)
for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, sc, wc, autojunk=False).get_opcodes():
    if tag in ('equal', 'replace'):
        for d in range(i2 - i1): ct[i1 + d] = wt[j1 + int(d * (j2 - j1) / (i2 - i1))] if j2 > j1 else None
for i in range(len(ct)):
    if ct[i] is None: ct[i] = ct[i - 1] if i else wt[0]
out = []
for k, w in enumerate(script):
    idx = [i for i, o in enumerate(own) if o == k]
    out.append({"w": w, "t0": round(ct[idx[0]][0], 3), "t1": round(ct[idx[-1]][1], 3)})
json.dump({"audio": "voice.mp3", "duration": dur, "method": "whisper(small,ko)+char-align", "words": out}, open(out_path, 'w'), ensure_ascii=False, indent=0)
for i, w in enumerate(out): print(i, w['w'], w['t0'], end=' | ')
