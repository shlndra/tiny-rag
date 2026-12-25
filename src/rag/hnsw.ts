import { cosineSimilarityVec } from "./embeddings";
import type { HNSWStats, VectorSearchHit } from "./types";

class SeededRng {
  private s: number;
  constructor(seed = 1337) {
    this.s = seed >>> 0;
  }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
}

interface HNSWNode {
  id: number;
  level: number;
  /** neighbors[layer] = array of neighbor node IDs */
  neighbors: number[][];
}

export interface SearchWithTelemetry {
  hits: VectorSearchHit[];
  distanceEvaluations: number;
}

/**
 * Exact Brute-Force Cosine Similarity Index (ground-truth baseline for Recall@K).
 */
export function exactCosineSearch(
  query: Float32Array,
  vectors: Float32Array[],
  topK: number
): SearchWithTelemetry {
  if (vectors.length === 0 || query.length === 0) {
    return { hits: [], distanceEvaluations: 0 };
  }
  const scored: VectorSearchHit[] = [];
  for (let i = 0; i < vectors.length; i++) {
    scored.push({
      chunkIndex: i,
      similarity: cosineSimilarityVec(query, vectors[i]),
      rank: 0,
    });
  }
  scored.sort((a, b) => b.similarity - a.similarity);
  const top = scored.slice(0, Math.min(topK, scored.length));
  top.forEach((h, i) => {
    h.rank = i + 1;
  });
  return { hits: top, distanceEvaluations: vectors.length };
}

/**
 * Pure TypeScript Hierarchical Navigable Small World (HNSW) approximate nearest-neighbor graph.
 * Uses cosine distance d(a, b) = 1 - cosine(a, b), multi-layer greedy routing,
 * and bidirectional pruned neighbor lists (Algorithm 1 & 2 from Malkov & Yashunin 2018).
 */
export class HNSWIndex {
  private readonly M: number;
  private readonly maxM0: number;
  private readonly efConstruction: number;
  private readonly mL: number;
  private readonly vectors: Float32Array[];
  private readonly nodes: HNSWNode[] = [];
  private entryPoint = -1;
  private maxLevel = -1;
  private readonly rng: SeededRng;

  constructor(
    vectors: Float32Array[],
    options?: { M?: number; efConstruction?: number; seed?: number }
  ) {
    this.M = Math.max(4, options?.M ?? 10);
    this.maxM0 = this.M * 2;
    this.efConstruction = Math.max(16, options?.efConstruction ?? 48);
    this.mL = 1 / Math.log(this.M);
    this.vectors = vectors;
    this.rng = new SeededRng(options?.seed ?? 42);

    for (let i = 0; i < vectors.length; i++) {
      this.insert(i);
    }
  }

  private sampleLevel(): number {
    const u = Math.max(1e-7, this.rng.next());
    return Math.floor(-Math.log(u) * this.mL);
  }

  private distance(a: Float32Array, b: Float32Array): number {
    return 1 - cosineSimilarityVec(a, b);
  }

  private searchLayer(
    query: Float32Array,
    entryId: number,
    ef: number,
    layer: number
  ): { results: Array<{ id: number; dist: number }>; evals: number } {
    const visited = new Set<number>([entryId]);
    const entryDist = this.distance(query, this.vectors[entryId]);
    let evals = 1;

    // Small corpus-friendly candidate lists (sorted descending by dist for pop, ascending for best)
    const candidates: Array<{ id: number; dist: number }> = [{ id: entryId, dist: entryDist }];
    const best: Array<{ id: number; dist: number }> = [{ id: entryId, dist: entryDist }];

    while (candidates.length > 0) {
      candidates.sort((a, b) => a.dist - b.dist);
      const current = candidates.shift()!;
      const furthestDist = best[best.length - 1].dist;

      if (current.dist > furthestDist && best.length >= ef) {
        break;
      }

      const node = this.nodes[current.id];
      const neighbors = node.neighbors[layer];
      if (!neighbors) continue;

      for (let i = 0; i < neighbors.length; i++) {
        const nbId = neighbors[i];
        if (visited.has(nbId)) continue;
        visited.add(nbId);

        const d = this.distance(query, this.vectors[nbId]);
        evals += 1;

        if (best.length < ef || d < best[best.length - 1].dist) {
          candidates.push({ id: nbId, dist: d });
          best.push({ id: nbId, dist: d });
          best.sort((a, b) => a.dist - b.dist);
          if (best.length > ef) best.pop();
        }
      }
    }

    return { results: best, evals };
  }

  private insert(id: number): void {
    const level = this.sampleLevel();
    const node: HNSWNode = {
      id,
      level,
      neighbors: Array.from({ length: level + 1 }, () => []),
    };
    this.nodes.push(node);

    if (this.entryPoint === -1) {
      this.entryPoint = id;
      this.maxLevel = level;
      return;
    }

    let currObj = this.entryPoint;
    let currDist = this.distance(this.vectors[id], this.vectors[currObj]);

    // Phase 1: Greedy descent above target level
    for (let l = this.maxLevel; l > level; l--) {
      let changed = true;
      while (changed) {
        changed = false;
        const nbs = this.nodes[currObj].neighbors[l] ?? [];
        for (let i = 0; i < nbs.length; i++) {
          const nb = nbs[i];
          const d = this.distance(this.vectors[id], this.vectors[nb]);
          if (d < currDist) {
            currDist = d;
            currObj = nb;
            changed = true;
          }
        }
      }
    }

    // Phase 2: Bidirectional connection on levels min(maxLevel, level) .. 0
    for (let l = Math.min(this.maxLevel, level); l >= 0; l--) {
      const { results } = this.searchLayer(this.vectors[id], currObj, this.efConstruction, l);
      const maxLinks = l === 0 ? this.maxM0 : this.M;
      const selected = results.slice(0, maxLinks).map((r) => r.id);
      node.neighbors[l] = selected;

      for (let i = 0; i < selected.length; i++) {
        const nbId = selected[i];
        const nbNode = this.nodes[nbId];
        if (!nbNode.neighbors[l]) nbNode.neighbors[l] = [];
        if (!nbNode.neighbors[l].includes(id)) {
          nbNode.neighbors[l].push(id);
        }
        if (nbNode.neighbors[l].length > maxLinks) {
          // Prune furthest neighbor
          const scored = nbNode.neighbors[l].map((otherId) => ({
            otherId,
            dist: this.distance(this.vectors[nbId], this.vectors[otherId]),
          }));
          scored.sort((a, b) => a.dist - b.dist);
          nbNode.neighbors[l] = scored.slice(0, maxLinks).map((s) => s.otherId);
        }
      }

      if (results.length > 0) currObj = results[0].id;
    }

    if (level > this.maxLevel) {
      this.entryPoint = id;
      this.maxLevel = level;
    }
  }

  search(query: Float32Array, topK: number, efSearch = 32): SearchWithTelemetry {
    if (this.entryPoint === -1 || this.vectors.length === 0 || query.length === 0) {
      return { hits: [], distanceEvaluations: 0 };
    }

    let currObj = this.entryPoint;
    let currDist = this.distance(query, this.vectors[currObj]);
    let evals = 1;

    for (let l = this.maxLevel; l > 0; l--) {
      let changed = true;
      while (changed) {
        changed = false;
        const nbs = this.nodes[currObj].neighbors[l] ?? [];
        for (let i = 0; i < nbs.length; i++) {
          const nb = nbs[i];
          const d = this.distance(query, this.vectors[nb]);
          evals += 1;
          if (d < currDist) {
            currDist = d;
            currObj = nb;
            changed = true;
          }
        }
      }
    }

    const ef = Math.max(efSearch, topK);
    const layer0 = this.searchLayer(query, currObj, ef, 0);
    evals += layer0.evals;

    const hits: VectorSearchHit[] = layer0.results
      .slice(0, Math.min(topK, layer0.results.length))
      .map((r, i) => ({
        chunkIndex: r.id,
        similarity: 1 - r.dist,
        rank: i + 1,
      }));

    return { hits, distanceEvaluations: evals };
  }

  getStats(): HNSWStats {
    const layerCount = Math.max(0, this.maxLevel + 1);
    const layerCounts = Array.from({ length: layerCount }, () => 0);
    let edgeCount = 0;
    let l0DegreeSum = 0;

    for (const node of this.nodes) {
      for (let l = 0; l <= node.level; l++) {
        layerCounts[l] += 1;
        edgeCount += node.neighbors[l]?.length ?? 0;
      }
      l0DegreeSum += node.neighbors[0]?.length ?? 0;
    }

    return {
      nodeCount: this.nodes.length,
      layerCount,
      maxLayer: this.maxLevel,
      edgeCount: Math.round(edgeCount / 2),
      avgDegreeL0: this.nodes.length > 0 ? l0DegreeSum / this.nodes.length : 0,
      entryPoint: this.entryPoint,
      layerCounts,
    };
  }
}
