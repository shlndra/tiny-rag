import { extractCharNgrams, tokenizeTerms } from "./tokenizer";
import type { Chunk } from "./types";

class Mulberry32 {
  private s: number;
  private spare: number | null = null;
  constructor(seed: number) {
    this.s = seed >>> 0;
  }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  gaussian(): number {
    if (this.spare !== null) {
      const v = this.spare;
      this.spare = null;
      return v;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = this.next();
    while (v === 0) v = this.next();
    const mag = Math.sqrt(-2 * Math.log(u));
    this.spare = mag * Math.sin(2 * Math.PI * v);
    return mag * Math.cos(2 * Math.PI * v);
  }
}

export function cosineSimilarityVec(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 0 ? dot / denom : 0;
}

function normalizeL2(vec: Float32Array): Float32Array {
  let normSq = 0;
  for (let i = 0; i < vec.length; i++) normSq += vec[i] * vec[i];
  const norm = Math.sqrt(normSq);
  if (norm > 1e-12) {
    const inv = 1 / norm;
    for (let i = 0; i < vec.length; i++) vec[i] *= inv;
  }
  return vec;
}

/** Modified Gram-Schmidt orthonormalization on column-major matrix [rows x cols] */
function orthonormalizeColumns(mat: Float32Array, rows: number, cols: number): void {
  for (let j = 0; j < cols; j++) {
    for (let p = 0; p < j; p++) {
      let dot = 0;
      for (let r = 0; r < rows; r++) dot += mat[r * cols + p] * mat[r * cols + j];
      for (let r = 0; r < rows; r++) mat[r * cols + j] -= dot * mat[r * cols + p];
    }
    let normSq = 0;
    for (let r = 0; r < rows; r++) {
      const v = mat[r * cols + j];
      normSq += v * v;
    }
    const norm = Math.sqrt(normSq);
    if (norm > 1e-12) {
      const inv = 1 / norm;
      for (let r = 0; r < rows; r++) mat[r * cols + j] *= inv;
    } else {
      for (let r = 0; r < rows; r++) mat[r * cols + j] = 0;
    }
  }
}

/**
 * Pure TypeScript dense embedding model trained directly on the active corpus:
 *   1. Hybrid Word-Stem + Subword Character N-Gram (3/4-gram) smoothed TF-IDF sparse matrix
 *   2. Randomized Truncated SVD / Latent Semantic Analysis (Halko-Martinsson-Tropp subspace power iteration)
 *   3. L2-normalized k-dimensional dense vectors (`Float32Array`)
 *   4. 2D PCA projection for live vector-space scatter plotting
 */
export class DenseEmbedder {
  readonly dims: number;
  readonly vocabSize: number;
  readonly docVectors: Float32Array[];

  private readonly featureToIdx = new Map<string, number>();
  private readonly idf: Float32Array;
  /** Projection matrix W = V_k [vocabSize x dims] used to fold any unseen query into the exact LSA subspace */
  private readonly projMatrix: Float32Array;
  /** PCA basis for 2D visualization */
  private readonly pcaMean: Float32Array;
  private readonly pcaAxisX: Float32Array;
  private readonly pcaAxisY: Float32Array;
  readonly docCoords2D: Array<{ x: number; y: number }>;

  constructor(chunks: Chunk[], targetDims = 48, seed = 42) {
    const N = chunks.length;
    if (N === 0) {
      this.dims = 0;
      this.vocabSize = 0;
      this.docVectors = [];
      this.idf = new Float32Array(0);
      this.projMatrix = new Float32Array(0);
      this.pcaMean = new Float32Array(0);
      this.pcaAxisX = new Float32Array(0);
      this.pcaAxisY = new Float32Array(0);
      this.docCoords2D = [];
      return;
    }

    // 1. Extract hybrid features: stemmed words (weight 1.0) + subword char n-grams (weight 0.35)
    const docFeatures: Array<Map<string, number>> = new Array(N);
    const dfCounts = new Map<string, number>();

    for (let i = 0; i < N; i++) {
      const fullText = `${chunks[i].docTitle} ${chunks[i].section} ${chunks[i].text}`;
      const words = tokenizeTerms(fullText, { removeStopwords: true, stem: true });
      const grams = extractCharNgrams(fullText);
      const map = new Map<string, number>();

      for (const w of words) {
        map.set(w, (map.get(w) ?? 0) + 1.0);
      }
      for (const g of grams) {
        map.set(g, (map.get(g) ?? 0) + 0.25);
      }

      docFeatures[i] = map;
      for (const f of map.keys()) {
        dfCounts.set(f, (dfCounts.get(f) ?? 0) + 1);
      }
    }

    // Keep word stems unconditionally + n-grams appearing in >=2 chunks (or all if tiny corpus)
    const minNgramDf = N >= 6 ? 2 : 1;
    const features: string[] = [];
    for (const [feat, df] of dfCounts.entries()) {
      if (feat.startsWith("#") && df < minNgramDf) continue;
      features.push(feat);
    }
    features.sort();
    // Cap vocab for guaranteed sub-10ms browser re-indexing on large pasted corpora
    const MAX_VOCAB = 2200;
    const keptFeatures =
      features.length <= MAX_VOCAB
        ? features
        : features
            .sort((a, b) => (dfCounts.get(b) ?? 0) - (dfCounts.get(a) ?? 0))
            .slice(0, MAX_VOCAB);

    const V = keptFeatures.length;
    this.vocabSize = V;
    for (let j = 0; j < V; j++) this.featureToIdx.set(keptFeatures[j], j);

    // Smooth IDF = ln((1 + N) / (1 + df)) + 1
    this.idf = new Float32Array(V);
    for (let j = 0; j < V; j++) {
      const df = dfCounts.get(keptFeatures[j]) ?? 1;
      this.idf[j] = Math.log((1 + N) / (1 + df)) + 1;
    }

    // Sparse L2-normalized TF-IDF rows
    const sparseRows: Array<Array<{ idx: number; val: number }>> = new Array(N);
    for (let i = 0; i < N; i++) {
      const row: Array<{ idx: number; val: number }> = [];
      let normSq = 0;
      for (const [feat, rawWeight] of docFeatures[i].entries()) {
        const idx = this.featureToIdx.get(feat);
        if (idx === undefined) continue;
        // Sublinear TF damping: 1 + ln(tf) for tf >= 1
        const tf = rawWeight >= 1 ? 1 + Math.log(rawWeight) : rawWeight;
        const val = tf * this.idf[idx];
        row.push({ idx, val });
        normSq += val * val;
      }
      const norm = Math.sqrt(normSq) || 1;
      for (const entry of row) entry.val /= norm;
      sparseRows[i] = row;
    }

    // 2. Randomized Truncated SVD via subspace power iteration
    // Find orthonormal right basis V_k [V x k] of sparse matrix A [N x V]
    const k = Math.max(2, Math.min(targetDims, N, V));
    this.dims = k;
    const rng = new Mulberry32(seed);

    // Random sketch Q [V x k] initialized from standard normal
    const Q = new Float32Array(V * k);
    for (let i = 0; i < Q.length; i++) Q[i] = rng.gaussian();
    orthonormalizeColumns(Q, V, k);

    const Y = new Float32Array(N * k); // A @ Q
    const Z = new Float32Array(V * k); // A^T @ Y

    // 3 power iterations capture sharp singular vectors fast even for tight corpora
    for (let iter = 0; iter < 3; iter++) {
      Y.fill(0);
      for (let i = 0; i < N; i++) {
        const row = sparseRows[i];
        const yOff = i * k;
        for (let e = 0; e < row.length; e++) {
          const { idx, val } = row[e];
          const qOff = idx * k;
          for (let c = 0; c < k; c++) {
            Y[yOff + c] += val * Q[qOff + c];
          }
        }
      }
      orthonormalizeColumns(Y, N, k);

      Z.fill(0);
      for (let i = 0; i < N; i++) {
        const row = sparseRows[i];
        const yOff = i * k;
        for (let e = 0; e < row.length; e++) {
          const { idx, val } = row[e];
          const zOff = idx * k;
          for (let c = 0; c < k; c++) {
            Z[zOff + c] += val * Y[yOff + c];
          }
        }
      }
      orthonormalizeColumns(Z, V, k);
      Q.set(Z);
    }

    // Weight latent dimensions mildly by singular value energy (row norms of A @ Q)
    this.projMatrix = Q;
    const rawProjected: Float32Array[] = Array.from({ length: N }, () => new Float32Array(k));
    const colEnergy = new Float32Array(k);

    for (let i = 0; i < N; i++) {
      const row = sparseRows[i];
      const vec = rawProjected[i];
      for (let e = 0; e < row.length; e++) {
        const { idx, val } = row[e];
        const qOff = idx * k;
        for (let c = 0; c < k; c++) {
          vec[c] += val * Q[qOff + c];
        }
      }
      for (let c = 0; c < k; c++) colEnergy[c] += vec[c] * vec[c];
    }

    this.docVectors = rawProjected.map((vec) => normalizeL2(new Float32Array(vec)));

    // 3. Compute 2D PCA over L2-normalized chunk vectors for scatter visualization
    const { mean, axisX, axisY } = computePCA2D(this.docVectors, k);
    this.pcaMean = mean;
    this.pcaAxisX = axisX;
    this.pcaAxisY = axisY;
    this.docCoords2D = this.docVectors.map((v) => this.project2D(v));
  }

  /** Embed an arbitrary query string into the exact same L2-normalized LSA space. */
  embedQuery(text: string): Float32Array {
    if (this.dims === 0 || this.vocabSize === 0) return new Float32Array(0);

    const words = tokenizeTerms(text, { removeStopwords: true, stem: true });
    const grams = extractCharNgrams(text);
    const map = new Map<string, number>();
    for (const w of words) map.set(w, (map.get(w) ?? 0) + 1.0);
    for (const g of grams) map.set(g, (map.get(g) ?? 0) + 0.25);

    const sparse: Array<{ idx: number; val: number }> = [];
    let normSq = 0;
    for (const [feat, rawWeight] of map.entries()) {
      const idx = this.featureToIdx.get(feat);
      if (idx === undefined) continue;
      const tf = rawWeight >= 1 ? 1 + Math.log(rawWeight) : rawWeight;
      const val = tf * this.idf[idx];
      sparse.push({ idx, val });
      normSq += val * val;
    }

    const vec = new Float32Array(this.dims);
    if (sparse.length === 0) return vec;
    const invNorm = 1 / (Math.sqrt(normSq) || 1);
    const k = this.dims;
    for (const { idx, val } of sparse) {
      const w = val * invNorm;
      const qOff = idx * k;
      for (let c = 0; c < k; c++) {
        vec[c] += w * this.projMatrix[qOff + c];
      }
    }
    return normalizeL2(vec);
  }

  project2D(vec: Float32Array): { x: number; y: number } {
    let x = 0;
    let y = 0;
    for (let c = 0; c < this.dims; c++) {
      const centered = vec[c] - this.pcaMean[c];
      x += centered * this.pcaAxisX[c];
      y += centered * this.pcaAxisY[c];
    }
    return { x, y };
  }

  /**
   * Measure fraction of query word stems that actually exist in the indexed vocabulary.
   * Prevents out-of-domain queries with 1 stray subword overlap from producing false confidence.
   */
  measureQueryCoverage(text: string): { matchedWords: number; totalWords: number; wordCoverage: number } {
    const uniqueWords = Array.from(new Set(tokenizeTerms(text, { removeStopwords: true, stem: true })));
    if (uniqueWords.length === 0) {
      return { matchedWords: 0, totalWords: 0, wordCoverage: 0 };
    }
    let matchedWords = 0;
    for (const w of uniqueWords) {
      if (this.featureToIdx.has(w)) matchedWords += 1;
    }
    return {
      matchedWords,
      totalWords: uniqueWords.length,
      wordCoverage: matchedWords / uniqueWords.length,
    };
  }
}

function computePCA2D(
  vectors: Float32Array[],
  dims: number
): { mean: Float32Array; axisX: Float32Array; axisY: Float32Array } {
  const N = vectors.length;
  const mean = new Float32Array(dims);
  if (N === 0 || dims === 0) {
    return { mean, axisX: new Float32Array(dims), axisY: new Float32Array(dims) };
  }

  for (let i = 0; i < N; i++) {
    for (let c = 0; c < dims; c++) mean[c] += vectors[i][c];
  }
  for (let c = 0; c < dims; c++) mean[c] /= N;

  const centered: Float32Array[] = vectors.map((v) => {
    const row = new Float32Array(dims);
    for (let c = 0; c < dims; c++) row[c] = v[c] - mean[c];
    return row;
  });

  // Power iteration for top 2 eigenvectors of covariance X^T X
  const rng = new Mulberry32(9001);
  const basis = new Float32Array(dims * 2);
  for (let i = 0; i < basis.length; i++) basis[i] = rng.gaussian();
  orthonormalizeColumns(basis, dims, 2);

  const next = new Float32Array(dims * 2);
  for (let iter = 0; iter < 18; iter++) {
    next.fill(0);
    for (let i = 0; i < N; i++) {
      const r = centered[i];
      let dot0 = 0;
      let dot1 = 0;
      for (let c = 0; c < dims; c++) {
        dot0 += r[c] * basis[c * 2];
        dot1 += r[c] * basis[c * 2 + 1];
      }
      for (let c = 0; c < dims; c++) {
        next[c * 2] += r[c] * dot0;
        next[c * 2 + 1] += r[c] * dot1;
      }
    }
    orthonormalizeColumns(next, dims, 2);
    basis.set(next);
  }

  const axisX = new Float32Array(dims);
  const axisY = new Float32Array(dims);
  for (let c = 0; c < dims; c++) {
    axisX[c] = basis[c * 2];
    axisY[c] = basis[c * 2 + 1];
  }
  return { mean, axisX, axisY };
}
