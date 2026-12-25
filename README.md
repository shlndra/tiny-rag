# tiny-rag

A complete **Retrieval-Augmented Generation (RAG)** pipeline built from scratch in pure TypeScript (`Float32Array`) — zero LangChain, zero vector DB services, zero API keys, runs 100% inside the browser.

## What's Built From Scratch

- **Document Chunking (`src/rag/chunker.ts`)**
  - Fixed-window sliding chunker with overlap tracking
  - Sentence-boundary aware packing
  - Recursive Markdown-aware splitter preserving heading section metadata
- **Tokenizer & Stemmer (`src/rag/tokenizer.ts`)**
  - Stopword filtering, Porter-inspired stemming, 4-gram subword extraction, and offset-preserving spans for inline query term highlighting
- **Okapi BM25 Sparse Retrieval (`src/rag/bm25.ts`)**
  - Inverted index with non-negative Lucene/Robertson IDF, tunable `k1` / `b`, and per-term score contribution breakdown
- **Dense Embeddings (`src/rag/embeddings.ts`)**
  - Hybrid word-stem + 4-gram subword TF-IDF → Randomized Truncated SVD / LSA (`Float32Array` subspace power iteration) → L2-normalized vectors
  - Unseen-query folding + vocabulary coverage tracking for out-of-domain detection
  - Live 2D PCA projection for vector space scatter plotting
- **HNSW Vector Index (`src/rag/hnsw.ts`)**
  - Multi-layer Hierarchical Navigable Small World approximate nearest-neighbor graph alongside an Exact Brute-Force Cosine baseline with live distance evaluation counts & Recall@K
- **Hybrid Fusion & Re-Ranking (`src/rag/retriever.ts`)**
  - Reciprocal Rank Fusion (`RRF`), min-max Weighted Linear fusion, and Maximal Marginal Relevance (`MMR`) diversity re-ranking
- **Grounded Synthesis & Verification (`src/rag/generator.ts`)**
  - Extractive synthesis with clickable inline citations (`[1]`, `[2]`, `[3]`)
  - Groundedness score & out-of-domain **abstention guardrail**
  - Copyable LLM prompt context window preview
- **IR Evaluation Harness (`src/rag/evaluator.ts`)**
  - Benchmarks `BM25 Only`, `Dense SVD`, `Hybrid RRF`, and `Hybrid + MMR` across `Hit@K`, `MRR`, `Recall@K`, `NDCG@K`, and average latency

## Local Development

```bash
npm install
npm run test:rag   # Verifies chunking, BM25, SVD embeddings, HNSW recall, RRF, abstention & IR eval
npm run typecheck  # TypeScript strict check
npm run dev        # Starts Next.js dev server at http://localhost:3000
```

## Built-in Knowledge Bases
- **AI & RAG Handbook** — chunking, BM25, SVD/LSA, HNSW, RRF, MMR, abstention & evaluation
- **System Design Notes** — caching, consistent hashing, rate limiting, queues & tail latency
- **Product Playbook** — discovery interviews, activation, retention cohorts, pricing & A/B testing
- Plus **Add Custom Document** and **`.md` / `.txt` / `.json` upload** with live re-indexing.
