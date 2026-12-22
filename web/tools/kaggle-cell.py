# Taste Map: learns "fans of this also liked that" from the User Animelist Dataset.
# It saves one small file, taste-map-links.npz. No names or user numbers go into it.
import glob, os, time
import numpy as np, scipy.sparse as sp

PEOPLE = 500_000     # how many people to learn from. Lower this if the notebook runs out of memory.
KEEP, FEWEST = 150, 200
INPUT, OUTPUT = os.environ.get("TM_IN", "/kaggle/input"), os.environ.get("TM_OUT", "/kaggle/working")
start = time.time(); say = lambda *a: print(f"[{time.time() - start:4.0f}s]", *a, flush=True)

files = glob.glob(f"{INPUT}/**/ratings.npy", recursive=True)
if not files: raise SystemExit("Can't find ratings.npy. Click Add Input, search for 'User Animelist Dataset' by ramazanturann, add it, then press Run All again.")
raw = np.load(files[0], mmap_mode="r"); say(f"{len(raw):,} ratings found")

# Pick people at random, then read only their rows.
biggest = max(int(raw[i:i + 20_000_000, 0].max()) for i in range(0, len(raw), 20_000_000))
rng = np.random.default_rng(7); chosen = rng.random(biggest + 1) < min(1, PEOPLE / (biggest + 1)); parts = []
for i in range(0, len(raw), 20_000_000):
    block = np.asarray(raw[i:i + 20_000_000]); block = block[chosen[block[:, 0].astype(np.int64)] & (block[:, 2] > 0)]
    parts.append((block[:, 0].astype(np.int32), block[:, 1].astype(np.int32), block[:, 2].astype(np.float32)))
who, show, score = (np.concatenate(p) for p in zip(*parts)); del parts
o = np.lexsort((score, who)); who, show, score = who[o], show[o], score[o]
first = np.flatnonzero(np.r_[True, who[1:] != who[:-1]]); size = np.diff(np.r_[first, len(who)]); person = np.repeat(np.arange(len(first)), size)
say(f"{len(first):,} people, {len(who):,} ratings read")

# Someone likes a show if they scored it above their own middle score.
middle = score[first + size // 2]; like = (score > middle[person]) & (size[person] >= 20)
held = np.flatnonzero(size >= 60); held = rng.permutation(held)[:1500]; is_held = np.zeros(len(first), bool); is_held[held] = True   # kept apart to test on
train = like & ~is_held[person]
count = np.bincount(show[train], minlength=show.max() + 1); items = np.flatnonzero(count >= FEWEST); place = np.full(len(count), -1); place[items] = np.arange(len(items)); n = len(items)
use = train & (place[show] >= 0)
X = sp.csr_matrix((np.ones(use.sum(), np.float32), (person[use], place[show[use]])), shape=(len(first), n)); X.sum_duplicates(); X.data[:] = 1
long = np.asarray(X.sum(1)).ravel(); X = sp.diags((1 / np.sqrt(np.sqrt(long + 1))).astype(np.float32)) @ X; X = X[long > 1]      # long lists count for less
say(f"{n:,} shows with enough fans")

both = np.zeros((n, n), np.float32)
for i in range(0, X.shape[0], 20_000):
    b = X[i:i + 20_000]; both += (b.T @ b).toarray()
    if i % 100_000 == 0: say(f"learned from {i:,} people")
fans = both.diagonal().copy(); np.fill_diagonal(both, 0)
strength = both / (np.sqrt(fans)[:, None] * (fans + 3)[None, :] ** 0.7); near = np.argsort(-strength, axis=1)[:, :KEEP]
rows = is_held[person]
np.savez_compressed(f"{OUTPUT}/taste-map-links.npz", version=1, people=int((long > 1).sum()), items=items.astype(np.int32), count=count[items].astype(np.int32), fans=fans,
    near=near.astype(np.int16), both=np.take_along_axis(both, near, 1).astype(np.float16) if both.max() < 60000 else np.take_along_axis(both, near, 1),
    test_person=np.unique(person[rows], return_inverse=True)[1].astype(np.int16), test_show=show[rows].astype(np.int32), test_score=score[rows].astype(np.int8))
say(f"Done. taste-map-links.npz is {os.path.getsize(f'{OUTPUT}/taste-map-links.npz') / 1e6:.1f} MB. Download it from the Output panel and attach it in the chat.")
