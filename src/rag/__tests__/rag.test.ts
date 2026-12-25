import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BM25Index } from "../bm25";
import { chunkDocuments } from "../chunker";
import { DenseEmbedder, cosineSimilarityVec } from "../embeddings";
import { runEvaluationSuite } from "../evaluator";
import { HNSWIndex, exactCosineSearch } from "../hnsw";
import { KNOWLEDGE_BASES } from "../knowledge-bases";
import { DEFAULT_CHUNK_CONFIG, DEFAULT_RETRIEVAL_CONFIG, RAGPipeline } from "../pipeline";
import { fuseAndRerank } from "../retriever";
import { stemWord, tokenizeTerms } from "../tokenizer";

const handbook = KNOWLEDGE_BASES[0];

describe("Tokenizer & Chunking", () => {
  it("stems related words and strips stopwords consistently", () => {
    assert.equal(stemWord("retrieving"), stemWord("retrieve"));
    const terms = tokenizeTerms("The quick foxes are retrieving documents");
    assert.ok(!terms.includes("the"));
    assert.ok(!terms.includes("are"));
    assert.ok(terms.includes(stemWord("retrieve")));
  });

  it("chunks recursively while preserving markdown section headings", () => {
    const chunks = chunkDocuments(handbook.documents, {
      strategy: "recursive",
      chunkSize: 60,
      overlap: 12,
    });
    assert.ok(chunks.length > handbook.documents.length);
    assert.ok(chunks.some((c) => c.section.includes("Reciprocal Rank Fusion")));
    assert.ok(chunks.every((c) => c.text.length > 0 && c.tokenCount > 0));
  });

  it("creates overlapping prefix spans in fixed-window chunking", () => {
    const chunks = chunkDocuments([handbook.documents[0]], {
      strategy: "fixed",
      chunkSize: 40,
      overlap: 10,
    });
    assert.ok(chunks.length >= 2);
    assert.ok(chunks[1].overlapPrefixChars > 0, "Expected non-zero overlap between adjacent fixed chunks");
  });
});

describe("BM25 Sparse Retrieval", () => {
  it("ranks the exact matching document #1 with positive IDF and term breakdown", () => {
    const chunks = chunkDocuments(handbook.documents, DEFAULT_CHUNK_CONFIG);
    const bm25 = new BM25Index(chunks);
    const hits = bm25.search("Okapi BM25 k1 saturation parameter", 3);
    assert.ok(hits.length > 0);
    assert.equal(chunks[hits[0].chunkIndex].docId, "bm25");
    assert.ok(hits[0].score > 0);
    assert.ok(hits[0].terms.every((t) => t.idf > 0 && t.score > 0));
  });
});

describe("Dense SVD Embeddings & HNSW Graph", () => {
  it("builds L2-normalized vectors where topical queries beat unrelated queries", () => {
    const chunks = chunkDocuments(handbook.documents, DEFAULT_CHUNK_CONFIG);
    const embedder = new DenseEmbedder(chunks, 32, 42);

    for (const v of embedder.docVectors) {
      let normSq = 0;
      for (let i = 0; i < v.length; i++) normSq += v[i] * v[i];
      assert.ok(Math.abs(Math.sqrt(normSq) - 1) < 1e-4, `Vector not unit norm: ${Math.sqrt(normSq)}`);
    }

    const qRelevant = embedder.embedQuery("multi-layer graph approximate nearest neighbor search");
    const qIrrelevant = embedder.embedQuery("chocolate sourdough bakery frosting oven");
    const hnswIndices = chunks.map((c, i) => ({ c, i })).filter((x) => x.c.docId === "hnsw");
    const bestRel = Math.max(...hnswIndices.map((x) => cosineSimilarityVec(qRelevant, embedder.docVectors[x.i])));
    const bestIrr = Math.max(...hnswIndices.map((x) => cosineSimilarityVec(qIrrelevant, embedder.docVectors[x.i])));
    assert.ok(bestRel > bestIrr + 0.25, `Expected relevant (${bestRel}) >> irrelevant (${bestIrr})`);
  });

  it("achieves high Recall@K vs exact brute-force cosine search in HNSW", () => {
    const chunks = chunkDocuments(handbook.documents, DEFAULT_CHUNK_CONFIG);
    const embedder = new DenseEmbedder(chunks, 32, 42);
    const hnsw = new HNSWIndex(embedder.docVectors, { M: 8, efConstruction: 40, seed: 42 });
    const q = embedder.embedQuery("reciprocal rank fusion hybrid retrieval");

    const exact = exactCosineSearch(q, embedder.docVectors, 4);
    const approx = hnsw.search(q, 4, 32);
    const exactIds = new Set(exact.hits.map((h) => h.chunkIndex));
    const overlap = approx.hits.filter((h) => exactIds.has(h.chunkIndex)).length;

    assert.ok(overlap >= 3, `Expected HNSW recall >= 3/4, got ${overlap}/4`);
    assert.ok(hnsw.getStats().edgeCount > 0);
  });
});

describe("RRF Fusion, MMR, Grounded Synthesis & Evaluation", () => {
  it("rewards consensus chunks in Reciprocal Rank Fusion and suppresses duplicates with MMR", () => {
    const chunks = chunkDocuments(handbook.documents, DEFAULT_CHUNK_CONFIG);
    const embedder = new DenseEmbedder(chunks, 32, 42);

    const fused = fuseAndRerank(
      chunks,
      embedder.docVectors,
      [
        { chunkIndex: 0, similarity: 0.9, rank: 1 },
        { chunkIndex: 2, similarity: 0.7, rank: 2 },
      ],
      [
        { chunkIndex: 2, score: 8.5, rank: 1, terms: [] },
        { chunkIndex: 1, score: 6.2, rank: 2, terms: [] },
      ],
      { ...DEFAULT_RETRIEVAL_CONFIG, mode: "hybrid_rrf", denseWeight: 0.5, useMMR: false, topK: 3 }
    );
    // Chunk 2 appears in BOTH lists (rank 2 dense + rank 1 BM25) so it must win!
    assert.equal(fused.retrieved[0].chunkIndex, 2);
  });

  it("answers in-domain queries with verifiable inline citations and abstains off-topic", () => {
    const pipeline = new RAGPipeline(handbook.documents, DEFAULT_CHUNK_CONFIG);

    const inDomain = pipeline.query("How does Reciprocal Rank Fusion combine BM25 and dense vectors?");
    assert.equal(inDomain.answer.abstained, false);
    assert.ok(inDomain.answer.citations.length >= 1);
    assert.ok(inDomain.answer.text.includes("[1]"));
    assert.ok(inDomain.answer.groundednessScore > 0.7);
    assert.equal(inDomain.retrieved[0].chunk.docId, "fusion_mmr");

    const offTopic = pipeline.query("What is the best recipe for sourdough chocolate cake?");
    assert.equal(offTopic.answer.abstained, true);
    assert.equal(offTopic.answer.citations.length, 0);
  });

  it("computes strong IR benchmark metrics across all 4 strategies", () => {
    const pipeline = new RAGPipeline(handbook.documents, DEFAULT_CHUNK_CONFIG);
    const results = runEvaluationSuite(pipeline, handbook.evalSuite, DEFAULT_RETRIEVAL_CONFIG);
    assert.equal(results.length, 4);
    for (const r of results) {
      assert.ok(r.hitAtK >= 0.75, `Expected ${r.label} Hit@K >= 0.75, got ${r.hitAtK}`);
      assert.ok(r.mrr >= 0.65, `Expected ${r.label} MRR >= 0.65, got ${r.mrr}`);
      assert.ok(r.ndcgAtK >= 0.65 && r.ndcgAtK <= 1.0001);
    }
  });
});
