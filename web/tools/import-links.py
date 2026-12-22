"""Turns taste-map-links.npz, made by the Kaggle notebook, into public/liked.json. Usage: python3 tools/import-links.py taste-map-links.npz [year the ratings end]
Seasons fold into their series. Also writes two sets of people who were kept out of the learning: tune-ratings.csv for trying settings, and
test-ratings.csv for the final score only:
npx tsx tools/evaluate.ts test-ratings.csv public/liked.json"""
import json, sys, urllib.request
import numpy as np
NUMBERS = "https://raw.githubusercontent.com/MRamazan/AnimeRecBERT-Hybrid/main/Data/anime_to_malurl.json"
z = np.load(sys.argv[1], allow_pickle=False); until = int(sys.argv[2]) if len(sys.argv) > 2 else 2025; KEEP, POWER = 80, 0.5      # chosen on tune-ratings.csv; see the README
# The licence asks for this credit wherever the links are used, and doesn't allow commercial use.
FROM = {"name": "User Animelist Dataset by Ramazan Turan", "url": "https://www.kaggle.com/datasets/ramazanturann/user-animelist-dataset", "licence": "CC BY-NC 4.0", "licenceUrl": "https://creativecommons.org/licenses/by-nc/4.0/"}
mal = {int(k): int(v.rstrip("/").split("/")[-1]) for k, v in json.load(urllib.request.urlopen(NUMBERS)).items() if "myanimelist.net/anime/" in v}
series = {n: r[0] for r in json.load(open("public/ids.json"))["mal"] for n in r[1:]}
of = [series.get(mal.get(int(i), -1)) for i in z["items"]]
fans, count, both = {}, {}, {}
for i, a in enumerate(of):
    if a is None: continue
    fans[a] = max(fans.get(a, 0), float(z["fans"][i])); count[a] = max(count.get(a, 0), int(z["count"][i])); row = both.setdefault(a, {})
    for j, w in zip(z["near"][i], z["both"][i]):
        b = of[j]
        if b is not None and b != a: row[b] = max(row.get(b, 0), float(w))
# The notebook keeps each show's closest links only, so a link can be listed on one side and missing on the other. Fill in both.
for a, row in list(both.items()):
    for b, w in row.items():
        if b in both and w > both[b].get(a, 0): both[b][a] = w
near = {a: sorted(((b, w / (fans[a] ** .5 * (fans[b] + 3) ** POWER)) for b, w in row.items() if w > 0), key=lambda x: -x[1])[:KEEP] for a, row in both.items()}
json.dump({"version": 1, "people": int(z["people"]), "until": until, "who": "people", "from": FROM, "rows": [[a, count[a], *[x for b, w in r for x in (b, max(1, round(999 * w / r[0][1])))]] for a, r in near.items() if r]}, open("public/liked.json", "w"), separators=(",", ":"))
# Two groups who were kept out of the learning: one for choosing settings, and one that's only for the final score.
with open("tune-ratings.csv", "w") as tune, open("test-ratings.csv", "w") as test:
    for f in (tune, test): f.write("user_id,anime_id,rating\n")
    for p, s, r in zip(z["test_person"], z["test_show"], z["test_score"]):
        if int(s) in mal: (tune if p % 5 < 2 else test).write(f"{p},{mal[int(s)]},{r}\n")
print(f"{int(z['people']):,} people, {len(near):,} series with links")
