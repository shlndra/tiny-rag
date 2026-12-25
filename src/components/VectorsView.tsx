"use client";

import React from "react";
import { Compass, Layers, Sigma } from "lucide-react";
import type { RAGQueryResult } from "@/rag/types";
import { VectorSpaceChart } from "./VectorSpaceChart";

interface VectorsViewProps {
  result: RAGQueryResult | null;
}

export function VectorsView({ result }: VectorsViewProps) {
  if (!result) {
    return (
      <div className="rounded-2xl border border-white/[0.08] bg-[#10131b] py-16 text-center text-sm text-[#666e82]">
        Run a query on the Ask tab to visualize vector geometry and index traversal.
      </div>
    );
  }

  const { indexComparison, retrieved } = result;
  const { hnswStats } = indexComparison;
  const topHit = retrieved[0] ?? null;

  return (
    <div className="space-y-5">
      {/* 2D PCA Vector Space */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#10131b] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-[#38bdf8]" />
              <h2 className="text-xs font-medium uppercase tracking-wider text-[#939bae]">
                2D PCA Projection of Dense LSA Subspace
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#666e82]">
              {result.vectorPoints.length} chunks embedded into {result.embeddingDims}D Float32Array vectors via TF-IDF + Randomized Truncated SVD ({result.vocabSize.toLocaleString()} vocab features).
            </p>
          </div>
          <span className="rounded-full border border-[#38bdf8]/35 bg-[#38bdf8]/10 px-3 py-1 font-mono text-[11px] text-[#7dd3fc]">
            Hover points to inspect chunks
          </span>
        </div>

        <VectorSpaceChart
          points={result.vectorPoints}
          queryPoint={result.queryPoint}
          queryText={result.query}
        />
      </div>

      {/* Bottom Grid: HNSW vs Exact + BM25 Term Contribution Breakdown */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* HNSW Index Telemetry */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#10131b] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#a78bfa]" />
            <h2 className="text-xs font-medium uppercase tracking-wider text-[#939bae]">
              HNSW Multi-Layer Graph vs Exact Cosine
            </h2>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-white/[0.06] bg-[#090b10] p-3">
              <div className="text-[10.5px] uppercase text-[#666e82]">Recall@{result.config.topK}</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#3fd1a0]">
                {(indexComparison.hnswRecallAtK * 100).toFixed(0)}%
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-[#090b10] p-3">
              <div className="text-[10.5px] uppercase text-[#666e82]">HNSW Evals</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#38bdf8]">
                {indexComparison.hnswDistEvals}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-[#090b10] p-3">
              <div className="text-[10.5px] uppercase text-[#666e82]">Exact Evals</div>
              <div className="mt-1 font-mono text-lg font-semibold text-[#c7cdd9]">
                {indexComparison.exactDistEvals}
              </div>
            </div>
          </div>

          {/* Layer distribution bars */}
          <div className="space-y-2.5 pt-1">
            <div className="flex justify-between font-mono text-[11px] text-[#7b8396]">
              <span>Graph Hierarchy ({hnswStats.layerCount} layers)</span>
              <span>{hnswStats.edgeCount} edges · avg deg {hnswStats.avgDegreeL0.toFixed(1)}</span>
            </div>
            {hnswStats.layerCounts
              .map((count, layer) => ({ count, layer }))
              .reverse()
              .map(({ count, layer }) => {
                const pct = hnswStats.nodeCount > 0 ? (count / hnswStats.nodeCount) * 100 : 0;
                return (
                  <div key={layer} className="grid grid-cols-[54px_1fr_54px] items-center gap-3 font-mono text-xs">
                    <span className="text-[#939bae]">L{layer}</span>
                    <div className="h-2.5 overflow-hidden rounded-full bg-white/[0.05]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(4, pct)}%`,
                          background:
                            layer === 0
                              ? "linear-gradient(90deg, #38bdf8, #3fd1a0)"
                              : "linear-gradient(90deg, #a78bfa, #38bdf8)",
                        }}
                      />
                    </div>
                    <span className="text-right text-[11px] text-[#d9dce5]">
                      {count} {count === 1 ? "node" : "nodes"}
                    </span>
                  </div>
                );
              })}
          </div>
        </div>

        {/* BM25 Scoring Breakdown Table */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#10131b] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sigma className="h-4 w-4 text-[#f09a4e]" />
              <h2 className="text-xs font-medium uppercase tracking-wider text-[#939bae]">
                Top Hit BM25 Term Math
              </h2>
            </div>
            {topHit && (
              <span className="truncate font-mono text-[11px] text-[#f7be85]">
                [1] {topHit.chunk.docTitle}
              </span>
            )}
          </div>

          {!topHit || topHit.bm25Breakdown.length === 0 ? (
            <div className="rounded-xl border border-white/[0.06] bg-[#090b10] py-10 text-center text-xs text-[#666e82]">
              No exact lexical term overlap on the top retrieved chunk (score driven by dense SVD similarity).
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/[0.06] bg-[#090b10]">
              <table className="w-full text-left font-mono text-xs">
                <thead className="border-b border-white/[0.06] text-[10px] uppercase text-[#666e82]">
                  <tr>
                    <th className="px-3 py-2.5">Term (stem)</th>
                    <th className="px-3 py-2.5 text-right">TF</th>
                    <th className="px-3 py-2.5 text-right">DF</th>
                    <th className="px-3 py-2.5 text-right">IDF</th>
                    <th className="px-3 py-2.5 text-right">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {topHit.bm25Breakdown.map((t) => (
                    <tr key={t.term}>
                      <td className="px-3 py-2 text-[#f2efe9]">
                        {t.rawTerm}{" "}
                        {t.term !== t.rawTerm && (
                          <span className="text-[#666e82]">({t.term})</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right text-[#939bae]">{t.tf}</td>
                      <td className="px-3 py-2 text-right text-[#939bae]">{t.df}</td>
                      <td className="px-3 py-2 text-right text-[#38bdf8]">{t.idf.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-semibold text-[#f09a4e]">
                        +{t.score.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
