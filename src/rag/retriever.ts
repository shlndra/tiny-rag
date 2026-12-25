import { cosineSimilarityVec } from "./embeddings";
import type {
  BM25Hit,
  Chunk,
  RetrievalConfig,
  RetrievedChunk,
  VectorSearchHit,
} from "./types";

interface CandidateRecord {
  chunkIndex: number;
  denseRank: number | null;
  denseScore: number;
  bm25Rank: number | null;
  bm25Score: number;
  rrfScore: number;
  linearScore: number;
  baseScore: number;
  bm25Hit: BM25Hit | null;
}

/**
 * Fuse sparse (BM25) and dense (SVD cosine) rankings via Reciprocal Rank Fusion (RRF)
 * or min-max normalized Weighted Linear fusion, followed by optional MMR diversity re-ranking.
 */
export function fuseAndRerank(
  chunks: Chunk[],
  docVectors: Float32Array[],
  denseHits: VectorSearchHit[],
  bm25Hits: BM25Hit[],
  config: RetrievalConfig
): {
  retrieved: RetrievedChunk[];
  suppressed: Array<{ chunk: Chunk; denseScore: number; bm25Score: number; reason: string }>;
} {
  const candidatesMap = new Map<number, CandidateRecord>();
  const ensure = (idx: number): CandidateRecord => {
    let rec = candidatesMap.get(idx);
    if (!rec) {
      rec = {
        chunkIndex: idx,
        denseRank: null,
        denseScore: 0,
        bm25Rank: null,
        bm25Score: 0,
        rrfScore: 0,
        linearScore: 0,
        baseScore: 0,
        bm25Hit: null,
      };
      candidatesMap.set(idx, rec);
    }
    return rec;
  };

  for (const h of denseHits) {
    const rec = ensure(h.chunkIndex);
    rec.denseRank = h.rank;
    rec.denseScore = h.similarity;
  }
  for (const h of bm25Hits) {
    const rec = ensure(h.chunkIndex);
    rec.bm25Rank = h.rank;
    rec.bm25Score = h.score;
    rec.bm25Hit = h;
  }

  const list = Array.from(candidatesMap.values());
  if (list.length === 0) {
    return { retrieved: [], suppressed: [] };
  }

  // Min-max bounds for linear fusion mode
  const maxDense = Math.max(1e-6, ...list.map((c) => Math.max(0, c.denseScore)));
  const maxBm25 = Math.max(1e-6, ...list.map((c) => Math.max(0, c.bm25Score)));
  const wDense = Math.max(0, Math.min(1, config.denseWeight));
  const wSparse = 1 - wDense;

  for (const rec of list) {
    const denseRrf = rec.denseRank !== null ? 1 / (config.rrfK + rec.denseRank) : 0;
    const bm25Rrf = rec.bm25Rank !== null ? 1 / (config.rrfK + rec.bm25Rank) : 0;
    rec.rrfScore = wDense * denseRrf + wSparse * bm25Rrf;

    const normDense = Math.max(0, rec.denseScore) / maxDense;
    const normBm25 = Math.max(0, rec.bm25Score) / maxBm25;
    rec.linearScore = wDense * normDense + wSparse * normBm25;

    if (config.mode === "dense") {
      rec.baseScore = rec.denseScore;
    } else if (config.mode === "bm25") {
      rec.baseScore = rec.bm25Score;
    } else if (config.mode === "hybrid_linear") {
      rec.baseScore = rec.linearScore;
    } else {
      rec.baseScore = rec.rrfScore;
    }
  }

  // Filter out completely unrelated zero-score entries when running pure BM25
  const eligible =
    config.mode === "bm25" ? list.filter((r) => r.bm25Score > 0) : list;
  eligible.sort((a, b) => b.baseScore - a.baseScore);

  const pool = eligible.slice(0, Math.max(config.topK, config.candidatePool));
  const targetK = Math.min(config.topK, pool.length);

  let selected: Array<{ rec: CandidateRecord; mmrScore: number | null }> = [];
  const suppressed: Array<{ chunk: Chunk; denseScore: number; bm25Score: number; reason: string }> = [];

  if (!config.useMMR || targetK <= 1 || pool.length <= 1) {
    selected = pool.slice(0, targetK).map((rec) => ({ rec, mmrScore: null }));
    for (const dropped of pool.slice(targetK, targetK + 3)) {
      suppressed.push({
        chunk: chunks[dropped.chunkIndex],
        denseScore: dropped.denseScore,
        bm25Score: dropped.bm25Score,
        reason: "Below Top-K cutoff",
      });
    }
  } else {
    // Maximal Marginal Relevance (MMR):
    //   MMR(d) = λ * rel(d) - (1 - λ) * max_{s ∈ Selected} sim(d, s)
    const maxRel = Math.max(1e-6, ...pool.map((p) => Math.max(0, p.baseScore)));
    const lambda = Math.max(0, Math.min(1, config.mmrLambda));
    const remaining = [...pool];

    while (selected.length < targetK && remaining.length > 0) {
      let bestIdx = 0;
      let bestMmr = -Infinity;

      for (let i = 0; i < remaining.length; i++) {
        const cand = remaining[i];
        const rel = Math.max(0, cand.baseScore) / maxRel;
        let maxSimToSelected = 0;
        if (selected.length > 0 && docVectors[cand.chunkIndex]) {
          for (const prev of selected) {
            const pv = docVectors[prev.rec.chunkIndex];
            if (!pv) continue;
            const sim = Math.max(0, cosineSimilarityVec(docVectors[cand.chunkIndex], pv));
            if (sim > maxSimToSelected) maxSimToSelected = sim;
          }
        }
        const mmr = lambda * rel - (1 - lambda) * maxSimToSelected;
        if (mmr > bestMmr) {
          bestMmr = mmr;
          bestIdx = i;
        }
      }

      const [picked] = remaining.splice(bestIdx, 1);
      selected.push({ rec: picked, mmrScore: bestMmr });
    }

    // Track up to 3 high-relevance candidates suppressed for redundancy
    const selectedIds = new Set(selected.map((s) => s.rec.chunkIndex));
    for (const cand of pool) {
      if (selectedIds.has(cand.chunkIndex)) continue;
      let highestSim = 0;
      let closestTitle = "";
      for (const s of selected) {
        const sim = cosineSimilarityVec(docVectors[cand.chunkIndex], docVectors[s.rec.chunkIndex]);
        if (sim > highestSim) {
          highestSim = sim;
          closestTitle = chunks[s.rec.chunkIndex].section;
        }
      }
      suppressed.push({
        chunk: chunks[cand.chunkIndex],
        denseScore: cand.denseScore,
        bm25Score: cand.bm25Score,
        reason:
          highestSim > 0.45
            ? `MMR redundant (${(highestSim * 100).toFixed(0)}% similar to "${closestTitle}")`
            : "Below Top-K cutoff",
      });
      if (suppressed.length >= 3) break;
    }
  }

  const retrieved: RetrievedChunk[] = selected.map(({ rec, mmrScore }, i) => ({
    chunk: chunks[rec.chunkIndex],
    chunkIndex: rec.chunkIndex,
    finalRank: i + 1,
    finalScore: rec.baseScore,
    denseRank: rec.denseRank,
    denseScore: rec.denseScore,
    bm25Rank: rec.bm25Rank,
    bm25Score: rec.bm25Score,
    rrfScore: rec.rrfScore,
    linearScore: rec.linearScore,
    mmrScore,
    matchedTerms: rec.bm25Hit ? rec.bm25Hit.terms.map((t) => t.rawTerm) : [],
    bm25Breakdown: rec.bm25Hit ? rec.bm25Hit.terms : [],
    citationNumber: i + 1,
  }));

  return { retrieved, suppressed };
}
