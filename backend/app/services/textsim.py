"""Semantic-ish similarity between a candidate and each founder/startup.

Default: TF-IDF cosine over unigrams + bigrams, pure Python (zero dependencies,
instant on a few hundred documents). If `sentence-transformers` is installed
(optional, ~500MB with torch), the all-MiniLM-L6-v2 embedding model is used
instead. Startup vectors are computed once and cached per corpus.
"""
import math
import re
from collections import Counter
from functools import lru_cache

STOP = set("""a an and are as at be by for from has have in is it its of on or that the this to was were will with
we our you your i my me they their them he she his her who which while into about over more most other such than
then also using used use based build built across including within via per new company founded founder co cofounder
india indian startup startups platform services service""".split())

_TOKEN = re.compile(r"[a-z][a-z0-9+#.]*")


def tokenize(text: str) -> list[str]:
    toks = [t.strip(".") for t in _TOKEN.findall((text or "").lower())]
    toks = [t for t in toks if t and t not in STOP and len(t) > 1]
    return toks + [f"{a}_{b}" for a, b in zip(toks, toks[1:])]


class TfidfIndex:
    def __init__(self, docs: dict[int, str]):
        self.tfs = {k: Counter(tokenize(v)) for k, v in docs.items()}
        n = len(docs) or 1
        df = Counter()
        for tf in self.tfs.values():
            df.update(tf.keys())
        self.idf = {t: math.log((1 + n) / (1 + c)) + 1 for t, c in df.items()}
        self.vecs = {k: self._vec(tf) for k, tf in self.tfs.items()}

    def _vec(self, tf: Counter) -> dict[str, float]:
        v = {t: (1 + math.log(c)) * self.idf.get(t, math.log(len(self.tfs) + 1) + 1) for t, c in tf.items()}
        norm = math.sqrt(sum(x * x for x in v.values())) or 1.0
        return {t: x / norm for t, x in v.items()}

    def similarities(self, query: str) -> dict[int, float]:
        q = self._vec(Counter(tokenize(query)))
        return {k: sum(w * vec.get(t, 0.0) for t, w in q.items()) for k, vec in self.vecs.items()}


_embedder = None
_embedder_checked = False


def _get_embedder():
    global _embedder, _embedder_checked
    if not _embedder_checked:
        _embedder_checked = True
        try:
            from sentence_transformers import SentenceTransformer  # optional dependency
            _embedder = SentenceTransformer("all-MiniLM-L6-v2")
        except Exception:
            _embedder = None
    return _embedder


def method_name() -> str:
    return "sentence-transformers (all-MiniLM-L6-v2)" if _get_embedder() else "TF-IDF cosine"


@lru_cache(maxsize=4)
def _cached_index(corpus_key: tuple) -> TfidfIndex:
    return TfidfIndex(dict(corpus_key))


@lru_cache(maxsize=4)
def _cached_embeddings(corpus_key: tuple):
    emb = _get_embedder()
    keys = [k for k, _ in corpus_key]
    vecs = emb.encode([v for _, v in corpus_key], normalize_embeddings=True)
    return keys, vecs


def similarity_scores(query: str, docs: dict[int, str]) -> dict[int, float]:
    """Return 0-100 scores. Scores are rescaled relative to the best match for this
    candidate, so the top document gets ~100 and others are proportional."""
    if not query.strip() or not docs:
        return {k: 0.0 for k in docs}
    corpus_key = tuple(sorted(docs.items()))
    emb = _get_embedder()
    if emb is not None:
        keys, vecs = _cached_embeddings(corpus_key)
        q = emb.encode([query], normalize_embeddings=True)[0]
        raw = {k: float(max(0.0, (v @ q))) for k, v in zip(keys, vecs)}
    else:
        raw = _cached_index(corpus_key).similarities(query)
    top = max(raw.values()) if raw else 0
    if top <= 0:
        return {k: 0.0 for k in raw}
    return {k: round(v / top * 100, 1) for k, v in raw.items()}
