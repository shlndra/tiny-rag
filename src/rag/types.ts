export type ChunkStrategy = "recursive" | "sentence" | "fixed";

export type RetrievalMode = "hybrid_rrf" | "hybrid_linear" | "dense" | "bm25";

export type VectorIndexType = "hnsw" | "exact";

export type KnowledgeBaseId = "rag_handbook" | "system_design" | "product_playbook";

export interface SourceDocument {
  id: string;
  title: string;
  category: string;
  content: string;
}

export interface ChunkConfig {
  strategy: ChunkStrategy;
  /** Target words per chunk */
  chunkSize: number;
  /** Overlapping words between consecutive chunks */
  overlap: number;
}

export interface Chunk {
  id: string;
  docId: string;
  docTitle: string;
  category: string;
  section: string;
  chunkIndex: number;
  text: string;
  startChar: number;
  endChar: number;
  /** Approximate word/token count */
  tokenCount: number;
  /** Overlapping prefix length in characters (for visual highlighting) */
  overlapPrefixChars: number;
}

export interface BM25TermBreakdown {
  term: string;
  rawTerm: string;
  tf: number;
  df: number;
  idf: number;
  score: number;
}

export interface BM25Hit {
  chunkIndex: number;
  score: number;
  rank: number;
  terms: BM25TermBreakdown[];
}

export interface VectorSearchHit {
  chunkIndex: number;
  similarity: number;
  rank: number;
}

export interface HNSWStats {
  nodeCount: number;
  layerCount: number;
  maxLayer: number;
  edgeCount: number;
  avgDegreeL0: number;
  entryPoint: number;
  layerCounts: number[];
}

export interface RetrievalConfig {
  mode: RetrievalMode;
  indexType: VectorIndexType;
  topK: number;
  candidatePool: number;
  rrfK: number;
  /** 0 = pure BM25, 1 = pure Dense */
  denseWeight: number;
  bm25K1: number;
  bm25B: number;
  /** MMR lambda: 1 = pure relevance, 0 = pure diversity */
  useMMR: boolean;
  mmrLambda: number;
  /** Minimum similarity/relevance threshold to avoid hallucinating on off-topic queries */
  abstentionThreshold: number;
  /** Embedding dimensionality for SVD/LSA */
  embeddingDims: number;
}

export interface RetrievedChunk {
  chunk: Chunk;
  chunkIndex: number;
  finalRank: number;
  finalScore: number;
  denseRank: number | null;
  denseScore: number;
  bm25Rank: number | null;
  bm25Score: number;
  rrfScore: number;
  linearScore: number;
  mmrScore: number | null;
  matchedTerms: string[];
  bm25Breakdown: BM25TermBreakdown[];
  citationNumber: number;
}

export interface CitationSpan {
  citationNumber: number;
  chunkId: string;
  docTitle: string;
  section: string;
  quote: string;
  score: number;
}

export interface AnswerSentence {
  text: string;
  citations: number[];
  supportScore: number;
}

export interface GeneratedAnswer {
  abstained: boolean;
  abstainReason: string | null;
  text: string;
  sentences: AnswerSentence[];
  citations: CitationSpan[];
  groundednessScore: number;
  maxDenseSim: number;
  maxBM25Score: number;
  uniqueDocsCited: number;
  contextTokensUsed: number;
  promptPreview: string;
}

export interface StageTimings {
  chunkAndIndexMs: number;
  embedQueryMs: number;
  bm25Ms: number;
  vectorSearchMs: number;
  fusionAndMMRMs: number;
  synthesizeMs: number;
  totalMs: number;
}

export interface IndexComparison {
  indexUsed: VectorIndexType;
  exactDistEvals: number;
  hnswDistEvals: number;
  hnswRecallAtK: number;
  exactMs: number;
  hnswMs: number;
  hnswStats: HNSWStats;
}

export interface VectorPoint2D {
  chunkIndex: number;
  docId: string;
  docTitle: string;
  section: string;
  snippet: string;
  x: number;
  y: number;
  isRetrieved: boolean;
  citationNumber: number | null;
  denseScore: number;
}

export interface RAGQueryResult {
  query: string;
  queryTerms: string[];
  config: RetrievalConfig;
  retrieved: RetrievedChunk[];
  /** Unselected top candidates (useful for showing MMR diversity suppression) */
  suppressedCandidates: Array<{
    chunk: Chunk;
    denseScore: number;
    bm25Score: number;
    reason: string;
  }>;
  answer: GeneratedAnswer;
  timings: StageTimings;
  indexComparison: IndexComparison;
  vectorPoints: VectorPoint2D[];
  queryPoint: { x: number; y: number };
  embeddingDims: number;
  vocabSize: number;
}

export interface EvalQuestion {
  id: string;
  question: string;
  expectedDocIds: string[];
  expectedKeywords: string[];
}

export interface KnowledgeBase {
  id: KnowledgeBaseId;
  label: string;
  tagline: string;
  sampleQueries: Array<{ text: string; offTopic?: boolean }>;
  documents: SourceDocument[];
  evalSuite: EvalQuestion[];
}

export interface StrategyEvalMetrics {
  strategyId: "bm25" | "dense" | "hybrid_rrf" | "hybrid_mmr";
  label: string;
  hitAtK: number;
  mrr: number;
  recallAtK: number;
  ndcgAtK: number;
  avgLatencyMs: number;
  perQuery: Array<{
    id: string;
    question: string;
    expectedDocIds: string[];
    retrievedDocIds: string[];
    firstHitRank: number | null;
    hit: boolean;
    recall: number;
    ndcg: number;
    latencyMs: number;
  }>;
}
