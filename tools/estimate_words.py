# Estimate word timings for a Korean script when no voice track exists yet.
# usage: python3 estimate_words.py script.txt out.json [syllables_per_sec]
import sys, json, re
src, dst = sys.argv[1], sys.argv[2]
rate = float(sys.argv[3]) if len(sys.argv) > 3 else 6.3
t, words = 0.3, []
for w in open(src, encoding='utf8').read().split():
    syl = len(re.findall(r'[가-힣]', w)) + len(re.findall(r'\d', w)) * 1.2 or 1
    d = syl / rate
    words.append({"w": w, "t0": round(t, 3), "t1": round(t + d, 3)})
    t += d
    if w[-1] in '.!?': t += 0.35
    elif w[-1] == ',': t += 0.18
    else: t += 0.03
json.dump({"audio": None, "duration": round(t + 0.8, 2), "method": "estimate", "words": words}, open(dst, 'w', encoding='utf8'), ensure_ascii=False, indent=0)
print(len(words), 'words', round(t + 0.8, 2), 's')
