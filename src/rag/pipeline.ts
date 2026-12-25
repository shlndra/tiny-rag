import { BM25Index } from "./bm25";
import { chunkDocuments } from "./chunker";
import { DenseEmbedder } from "./embeddings";
import { synthesizeGroundedAnswer } from "./generator";
import { HNSWIndex, exactCosineSearch } from "./hnsw";
import { fuseAndRerank } from "./retriever";
import { tokenizeTerms } from "./tokenizer";
import type {
  Chunk,
  ChunkConfig,
  IndexComparison,
  RAGQueryResult,
  RetrievalConfig,
  SourceDocument,
  VectorPoint2D,
} from "./types";

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

export const DEFAULT_CHUNK_CONFIG: ChunkConfig = {
  strategy: "recursive",
  chunkSize: 64,
  overlap: 12,
};

export const DEFAULT_RETRIEVAL_CONFIG: RetrievalConfig = {
  mode: "hybrid_rrf",
  indexType: "hnsw",
  topK: 4,
  candidatePool: 12,
  rrfK: 60,
  denseWeight: 0.55,
  bm25K1: 1.5,
  bm25B: 0.75,
  useMMR: true,
  mmrLambda: 0.72,
  abstentionThreshold: 0.24,
  embeddingDims: 40,
};

/**
 * End-to-end pure TypeScript RAG Engine:
 *   Documents -> Chunker -> BM25 Inverted Index + TF-IDF/SVD Dense Embedder + HNSW Graph
 *   Query -> Embed + BM25 + HNSW/Exact -> RRF/Linear Fusion + MMR -> Grounded Synthesis + Citations
 */
export class RAGPipeline {
  readonly documents: SourceDocument[];
  readonly chunkConfig: ChunkConfig;
  readonly chunks: Chunk[];
  readonly bm25: BM25Index;
  readonly embedder: DenseEmbedder;
  readonly hnsw: HNSWIndex;
  readonly indexTimeMs: number;

  constructor(
    documents: SourceDocument[],
    chunkConfig: ChunkConfig = DEFAULT_CHUNK_CONFIG,
    embeddingDims = DEFAULT_RETRIEVAL_CONFIG.embeddingDims
  ) {
    const t0 = nowMs();
    this.documents = documents;
    this.chunkConfig = { ...chunkConfig };
    this.chunks = chunkDocuments(documents, chunkConfig);
    this.bm25 = new BM25Index(this.chunks);
    this.embedder = new DenseEmbedder(this.chunks, embeddingDims, 42);
    this.hnsw = new HNSWIndex(this.embedder.docVectors, { M: 8, efConstruction: 40, seed: 42 });
    this.indexTimeMs = nowMs() - t0;
  }

  query(rawQuery: string, config: RetrievalConfig = DEFAULT_RETRIEVAL_CONFIG): RAGQueryResult {
    const totalStart = nowMs();
    const queryTerms = Array.from(new Set(tokenizeTerms(rawQuery, { removeStopwords: true, stem: true })));

    // 1. Embed query into trained LSA subspace
    const tEmbed = nowMs();
    const queryVec = this.embedder.embedQuery(rawQuery);
    const embedQueryMs = nowMs() - tEmbed;

    // 2. Sparse BM25 retrieval
    const tBm25 = nowMs();
    const bm25Hits = this.bm25.search(rawQuery, config.candidatePool, config.bm25K1, config.bm25B);
    const bm25Ms = nowMs() - tBm25;

    // 3. Dense vector search (run both Exact & HNSW for real Recall@K telemetry!)
    const tExact = nowMs();
    const exactRes = exactCosineSearch(queryVec, this.embedder.docVectors, config.candidatePool);
    const exactMs = nowMs() - tExact;

    const tHnsw = nowMs();
    const hnswRes = this.hnsw.search(queryVec, config.candidatePool, Math.max(24, config.candidatePool * 2));
    const hnswMs = nowMs() - tHnsw;

    const activeDenseHits = config.indexType === "hnsw" ? hnswRes.hits : exactRes.hits;
    const vectorSearchMs = config.indexType === "hnsw" ? hnswMs : exactMs;

    // Compute exact HNSW Recall@K against brute-force cosine ground truth
    const recallK = Math.min(config.topK, exactRes.hits.length);
    const exactTopSet = new Set(exactRes.hits.slice(0, recallK).map((h) => h.chunkIndex));
    const hnswTopHits = hnswRes.hits.slice(0, recallK).filter((h) => exactTopSet.has(h.chunkIndex)).length;
    const hnswRecallAtK = recallK > 0 ? hnswTopHits / recallK : 1;

    const indexComparison: IndexComparison = {
      indexUsed: config.indexType,
      exactDistEvals: exactRes.distanceEvaluations,
      hnswDistEvals: hnswRes.distanceEvaluations,
      hnswRecallAtK,
      exactMs,
      hnswMs,
      hnswStats: this.hnsw.getStats(),
    };

    // 4. Hybrid fusion (RRF / Weighted Linear) + MMR diversity re-ranking
    const tFusion = nowMs();
    const { retrieved, suppressed } = fuseAndRerank(
      this.chunks,
      this.embedder.docVectors,
      activeDenseHits,
      bm25Hits,
      config
    );
    const fusionAndMMRMs = nowMs() - tFusion;

    // 5. Grounded extractive answer synthesis + inline citations + abstention guardrail
    const tSynth = nowMs();
    const answer = synthesizeGroundedAnswer(rawQuery, retrieved, this.embedder, queryVec, config);
    const synthesizeMs = nowMs() - tSynth;

    // 6. Build 2D PCA vector plot points
    const retrievedMap = new Map(retrieved.map((r) => [r.chunkIndex, r]));
    const fullDenseMap = new Map(exactRes.hits.map((h) => [h.chunkIndex, h.similarity]));
    const vectorPoints: VectorPoint2D[] = this.chunks.map((c, idx) => {
      const coord = this.embedder.docCoords2D[idx] ?? { x: 0, y: 0 };
      const r = retrievedMap.get(idx);
      return {
        chunkIndex: idx,
        docId: c.docId,
        docTitle: c.docTitle,
        section: c.section,
        snippet: c.text.slice(0, 120) + (c.text.length > 120 ? "…" : ""),
        x: coord.x,
        y: coord.y,
        isRetrieved: r !== undefined,
        citationNumber: r?.citationNumber ?? null,
        denseScore: r?.denseScore ?? fullDenseMap.get(idx) ?? 0,
      };
    });

    const queryPoint =
      queryVec.length > 0 ? this.embedder.project2D(queryVec) : { x: 0, y: 0 };

    return {
      query: rawQuery,
      queryTerms,
      config: { ...config },
      retrieved,
      suppressedCandidates: suppressed,
      answer,
      timings: {
        chunkAndIndexMs: this.indexTimeMs,
        embedQueryMs,
        bm25Ms,
        vectorSearchMs,
        fusionAndMMRMs,
        synthesizeMs,
        totalMs: nowMs() - totalStart,
      },
      indexComparison,
      vectorPoints,
      queryPoint,
      embeddingDims: this.embedder.dims,
      vocabSize: this.embedder.vocabSize,
    };
  }
}
