"use client";

import React from "react";
import type { EvalQuestion, StrategyEvalMetrics } from "@/rag/types";

interface EvalViewProps {
  evalSuite: EvalQuestion[];
  results: StrategyEvalMetrics[] | null;
  topK: number;
  onRunEval: () => void;
}

const COLORS: Record<StrategyEvalMetrics["strategyId"], string> = {
  bm25: "#9a5b13",
  dense: "#1e4e8c",
  hybrid_rrf: "#4c3b9e",
  hybrid_mmr: "#0f766e",
};

export function EvalView({ evalSuite, results, topK, onRunEval }: EvalViewProps) {
  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center justify-between gap-4 border border-[#e2e0da] bg-white p-4">
        <div>
          <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#52524e]">
            Information Retrieval Benchmark
          </h2>
          <p className="mt-0.5 text-[12px] text-[#78776f] tabular-nums">
            Evaluates {evalSuite.length} labeled queries across 4 retrieval strategies at K={topK}.
          </p>
        </div>

        <button
          type="button"
          onClick={onRunEval}
          className="border border-[#171717] bg-[#171717] px-4 py-2 text-[12.5px] font-medium text-white transition hover:bg-[#333333]"
        >
          Run Benchmark
        </button>
      </section>

      {!results ? (
        <div className="border border-[#e2e0da] bg-white py-16 text-center font-mono text-xs text-[#78776f]">
          no benchmark run yet
        </div>
      ) : (
        <>
          {/* Summary Table */}
          <section className="overflow-x-auto border border-[#e2e0da] bg-white">
            <table className="w-full min-w-[540px] text-left font-mono text-[12px] tabular-nums">
              <thead className="border-b border-[#e2e0da] bg-[#f9f8f6] text-[10px] uppercase text-[#52524e]">
                <tr>
                  <th className="px-4 py-2.5 font-normal">strategy</th>
                  <th className="px-4 py-2.5 text-right font-normal">hit@{topK}</th>
                  <th className="px-4 py-2.5 text-right font-normal">mrr</th>
                  <th className="px-4 py-2.5 text-right font-normal">recall@{topK}</th>
                  <th className="px-4 py-2.5 text-right font-normal">ndcg@{topK}</th>
                  <th className="px-4 py-2.5 text-right font-normal">avg latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efede8]">
                {results.map((r) => (
                  <tr key={r.strategyId}>
                    <td className="px-4 py-2.5 font-medium text-[#171717]">
                      <span
                        className="mr-2 inline-block h-2 w-2"
                        style={{ backgroundColor: COLORS[r.strategyId] }}
                      />
                      {r.label}
                    </td>
                    <td className="px-4 py-2.5 text-right">{r.hitAtK.toFixed(3)}</td>
                    <td
                      className="px-4 py-2.5 text-right font-semibold"
                      style={{ color: COLORS[r.strategyId] }}
                    >
                      {r.mrr.toFixed(3)}
                    </td>
                    <td className="px-4 py-2.5 text-right">{r.recallAtK.toFixed(3)}</td>
                    <td className="px-4 py-2.5 text-right">{r.ndcgAtK.toFixed(3)}</td>
                    <td className="px-4 py-2.5 text-right text-[#52524e]">
                      {r.avgLatencyMs.toFixed(2)}ms
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Compact Bar Grid */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { key: "hitAtK" as const, label: `Hit@${topK}` },
              { key: "mrr" as const, label: "MRR" },
              { key: "recallAtK" as const, label: `Recall@${topK}` },
              { key: "ndcgAtK" as const, label: `NDCG@${topK}` },
            ].map((metric) => (
              <div
                key={metric.key}
                className="space-y-2 border border-[#e2e0da] bg-white p-3.5"
              >
                <div className="border-b border-[#efede8] pb-1.5 font-mono text-[10.5px] uppercase text-[#52524e]">
                  {metric.label}
                </div>
                {results.map((r) => {
                  const val = r[metric.key];
                  return (
                    <div key={r.strategyId} className="space-y-0.5 font-mono text-[10.5px] tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-[#52524e]">{r.label}</span>
                        <span className="text-[#171717]">{val.toFixed(2)}</span>
                      </div>
                      <div className="h-1.5 bg-[#f0eee8]">
                        <div
                          className="h-full"
                          style={{
                            width: `${Math.max(2, val * 100)}%`,
                            backgroundColor: COLORS[r.strategyId],
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </section>

          {/* Per-Query First-Hit Rank Matrix */}
          <section className="border border-[#e2e0da] bg-white">
            <div className="border-b border-[#efede8] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[#52524e]">
              Per-Query First-Hit Rank
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-[12px]">
                <thead className="border-b border-[#e2e0da] bg-[#f9f8f6] font-mono text-[10px] uppercase text-[#78776f]">
                  <tr>
                    <th className="px-4 py-2 font-normal">query</th>
                    <th className="px-3 py-2 font-normal">expected_doc</th>
                    {results.map((r) => (
                      <th key={r.strategyId} className="px-3 py-2 text-center font-normal">
                        {r.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f2f0eb]">
                  {evalSuite.map((q, qIdx) => (
                    <tr key={q.id}>
                      <td className="max-w-[340px] px-4 py-2 text-[#171717]">{q.question}</td>
                      <td className="px-3 py-2 font-mono text-[10.5px] text-[#78776f]">
                        {q.expectedDocIds.join(", ")}
                      </td>
                      {results.map((r) => {
                        const row = r.perQuery[qIdx];
                        return (
                          <td key={r.strategyId} className="px-3 py-2 text-center font-mono text-[11px] tabular-nums">
                            {row.hit ? (
                              <span className="font-medium text-[#0f766e]">#{row.firstHitRank}</span>
                            ) : (
                              <span className="text-[#9f1239]">miss</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
