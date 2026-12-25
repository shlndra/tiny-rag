import type { RAGPipeline } from "./pipeline";
import type { EvalQuestion, RetrievalConfig, StrategyEvalMetrics } from "./types";

const STRATEGIES: Array<{
  strategyId: StrategyEvalMetrics["strategyId"];
  label: string;
  patch: Partial<RetrievalConfig>;
}> = [
  { strategyId: "bm25", label: "BM25 Only", patch: { mode: "bm25", useMMR: false } },
  { strategyId: "dense", label: "Dense SVD", patch: { mode: "dense", useMMR: false } },
  {
    strategyId: "hybrid_rrf",
    label: "Hybrid RRF",
    patch: { mode: "hybrid_rrf", useMMR: false },
  },
  {
    strategyId: "hybrid_mmr",
    label: "Hybrid + MMR",
    patch: { mode: "hybrid_rrf", useMMR: true },
  },
];

/**
 * Pure TypeScript Information Retrieval benchmark suite:
 * Computes Hit@K, MRR (Mean Reciprocal Rank), Recall@K, NDCG@K, and avg query latency.
 */
export function runEvaluationSuite(
  pipeline: RAGPipeline,
  questions: EvalQuestion[],
  baseConfig: RetrievalConfig
): StrategyEvalMetrics[] {
  const K = baseConfig.topK;

  return STRATEGIES.map((strat) => {
    const cfg: RetrievalConfig = { ...baseConfig, ...strat.patch };
    let hitSum = 0;
    let mrrSum = 0;
    let recallSum = 0;
    let ndcgSum = 0;
    let latencySum = 0;

    const perQuery: StrategyEvalMetrics["perQuery"] = [];

    for (const q of questions) {
      const res = pipeline.query(q.question, cfg);
      const expected = new Set(q.expectedDocIds);
      const retrievedDocIds = res.retrieved.map((r) => r.chunk.docId);

      // Deduplicate docIds in rank order for document-level IR metrics
      const seenDocs = new Set<string>();
      const uniqueRankedDocs: string[] = [];
      for (const docId of retrievedDocIds) {
        if (!seenDocs.has(docId)) {
          seenDocs.add(docId);
          uniqueRankedDocs.push(docId);
        }
      }

      let firstHitRank: number | null = null;
      let relevantFound = 0;
      let dcg = 0;

      for (let i = 0; i < Math.min(K, uniqueRankedDocs.length); i++) {
        if (expected.has(uniqueRankedDocs[i])) {
          if (firstHitRank === null) firstHitRank = i + 1;
          relevantFound += 1;
          dcg += 1 / Math.log2(i + 2);
        }
      }

      const idealCount = Math.min(K, expected.size);
      let idcg = 0;
      for (let i = 0; i < idealCount; i++) idcg += 1 / Math.log2(i + 2);

      const hit = firstHitRank !== null;
      const rr = firstHitRank !== null ? 1 / firstHitRank : 0;
      const recall = expected.size > 0 ? relevantFound / expected.size : 0;
      const ndcg = idcg > 0 ? dcg / idcg : 0;

      hitSum += hit ? 1 : 0;
      mrrSum += rr;
      recallSum += recall;
      ndcgSum += ndcg;
      latencySum += res.timings.totalMs;

      perQuery.push({
        id: q.id,
        question: q.question,
        expectedDocIds: q.expectedDocIds,
        retrievedDocIds: uniqueRankedDocs,
        firstHitRank,
        hit,
        recall,
        ndcg,
        latencyMs: res.timings.totalMs,
      });
    }

    const n = Math.max(1, questions.length);
    return {
      strategyId: strat.strategyId,
      label: strat.label,
      hitAtK: hitSum / n,
      mrr: mrrSum / n,
      recallAtK: recallSum / n,
      ndcgAtK: ndcgSum / n,
      avgLatencyMs: latencySum / n,
      perQuery,
    };
  });
}
