"use client";

import React from "react";
import { BarChart3, CheckCircle2, Play, XCircle } from "lucide-react";
import type { EvalQuestion, StrategyEvalMetrics } from "@/rag/types";

interface EvalViewProps {
  evalSuite: EvalQuestion[];
  results: StrategyEvalMetrics[] | null;
  topK: number;
  onRunEval: () => void;
}

const COLORS: Record<StrategyEvalMetrics["strategyId"], string> = {
  bm25: "#f09a4e",
  dense: "#38bdf8",
  hybrid_rrf: "#a78bfa",
  hybrid_mmr: "#3fd1a0",
};

export function EvalView({ evalSuite, results, topK, onRunEval }: EvalViewProps) {
  const bestMrr = results
    ? results.reduce((best, r) => (r.mrr > best.mrr ? r : best), results[0])
    : null;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#10131b] p-5">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#3fd1a0]" />
            <h2 className="text-xs font-medium uppercase tracking-wider text-[#939bae]">
              Retrieval Evaluation Harness
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#666e82]">
            Benchmarks {evalSuite.length} golden queries across BM25 Only, Dense SVD, Hybrid RRF, and Hybrid + MMR at Top-K = {topK}.
          </p>
        </div>

        <button
          type="button"
          onClick={onRunEval}
          className="inline-flex items-center gap-2 rounded-xl bg-[#3fd1a0] px-5 py-2.5 text-sm font-semibold text-[#090b10] transition hover:bg-[#5ce0b4]"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          Run Benchmark
        </button>
      </div>

      {!results ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#10131b] py-16 text-center text-sm text-[#666e82]">
          Click <span className="text-[#f2efe9] font-medium">Run Benchmark</span> to compute Hit@{topK}, MRR, Recall@{topK}, and NDCG@{topK} live in the browser.
        </div>
      ) : (
        <>
          {/* Strategy Summary Cards */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {results.map((r) => (
              <div
                key={r.strategyId}
                className={`rounded-2xl border p-4 ${
                  bestMrr?.strategyId === r.strategyId
                    ? "border-[#3fd1a0]/45 bg-[#3fd1a0]/[0.05]"
                    : "border-white/[0.08] bg-[#10131b]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#f2efe9]">{r.label}</span>
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: COLORS[r.strategyId] }}
                  />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-y-2 font-mono text-xs">
                  <div>
                    <div className="text-[10px] text-[#666e82]">Hit@{topK}</div>
                    <div className="text-[#f2efe9] font-semibold">{(r.hitAtK * 100).toFixed(0)}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#666e82]">MRR</div>
                    <div className="font-semibold" style={{ color: COLORS[r.strategyId] }}>
                      {r.mrr.toFixed(3)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#666e82]">NDCG@{topK}</div>
                    <div className="text-[#d9dce5]">{r.ndcgAtK.toFixed(3)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#666e82]">Avg Latency</div>
                    <div className="text-[#939bae]">{r.avgLatencyMs.toFixed(2)}ms</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Comparative Bar Chart */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#10131b] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-medium uppercase tracking-wider text-[#939bae]">
                Metric Comparison (Higher is Better)
              </h3>
              <div className="flex flex-wrap gap-3 text-[11px] font-mono text-[#939bae]">
                {results.map((r) => (
                  <span key={r.strategyId} className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-sm"
                      style={{ backgroundColor: COLORS[r.strategyId] }}
                    />
                    {r.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { key: "hitAtK" as const, label: `Hit@${topK}` },
                { key: "mrr" as const, label: "MRR" },
                { key: "recallAtK" as const, label: `Recall@${topK}` },
                { key: "ndcgAtK" as const, label: `NDCG@${topK}` },
              ].map((metric) => (
                <div key={metric.key} className="space-y-2.5 rounded-xl border border-white/[0.06] bg-[#090b10] p-3.5">
                  <div className="font-mono text-xs text-[#939bae]">{metric.label}</div>
                  {results.map((r) => {
                    const val = r[metric.key];
                    return (
                      <div key={r.strategyId} className="space-y-1">
                        <div className="flex justify-between font-mono text-[10.5px]">
                          <span className="text-[#b8bfce]">{r.label}</span>
                          <span className="text-[#f2efe9]">{val.toFixed(2)}</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
                          <div
                            className="h-full rounded-full transition-all duration-300"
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
            </div>
          </div>

          {/* Per-Query Diagnostic Matrix */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#10131b] p-5 space-y-3">
            <h3 className="text-xs font-medium uppercase tracking-wider text-[#939bae]">
              Per-Query First-Hit Rank Matrix
            </h3>
            <div className="overflow-x-auto rounded-xl border border-white/[0.06] bg-[#090b10]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.06] font-mono text-[10px] uppercase text-[#666e82]">
                  <tr>
                    <th className="px-4 py-2.5">Question</th>
                    <th className="px-3 py-2.5">Expected</th>
                    {results.map((r) => (
                      <th key={r.strategyId} className="px-3 py-2.5 text-center">
                        {r.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {evalSuite.map((q, qIdx) => (
                    <tr key={q.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-2.5 text-[#d9dce5] max-w-[320px]">{q.question}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-[#7b8396]">
                        {q.expectedDocIds.join(", ")}
                      </td>
                      {results.map((r) => {
                        const row = r.perQuery[qIdx];
                        return (
                          <td key={r.strategyId} className="px-3 py-2.5 text-center font-mono">
                            {row.hit ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#3fd1a0]/12 px-2 py-0.5 text-[11px] text-[#7fe3bf]">
                                <CheckCircle2 className="h-3 w-3" /> #{row.firstHitRank}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#f26c7d]/12 px-2 py-0.5 text-[11px] text-[#f69aa6]">
                                <XCircle className="h-3 w-3" /> miss
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
