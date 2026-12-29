"use client";

import React from "react";
import type { RAGQueryResult } from "@/rag/types";
import { VectorSpaceChart } from "./VectorSpaceChart";

interface VectorsViewProps {
  result: RAGQueryResult | null;
}

export function VectorsView({ result }: VectorsViewProps) {
  if (!result) {
    return (
      <div className="border border-[#e2e0da] bg-white py-16 text-center font-mono text-xs text-[#78776f]">
        run a query to project embeddings and graph traversal
      </div>
    );
  }

  const { indexComparison, retrieved } = result;
  const { hnswStats } = indexComparison;
  const topHit = retrieved[0] ?? null;

  return (
    <div className="space-y-4">
      <section className="border border-[#e2e0da] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#52524e]">
              2D PCA Projection · Truncated SVD / LSA Subspace
            </h2>
            <p className="mt-0.5 text-[12px] text-[#78776f] tabular-nums">
              {result.vectorPoints.length} chunks in {result.embeddingDims}D Float32Array vectors ({result.vocabSize.toLocaleString()} word-stem + 4-gram TF-IDF features).
            </p>
          </div>
        </div>

        <VectorSpaceChart
          points={result.vectorPoints}
          queryPoint={result.queryPoint}
          queryText={result.query}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="min-w-0 border border-[#e2e0da] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#efede8] pb-2">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#52524e]">
              HNSW Graph vs Exact Brute-Force
            </h2>
            <span className="font-mono text-[10.5px] text-[#78776f] tabular-nums">
              {hnswStats.edgeCount} edges · deg₀={hnswStats.avgDegreeL0.toFixed(1)}
            </span>
          </div>

          <div className="grid grid-cols-3 divide-x divide-[#efede8] border border-[#e2e0da] bg-[#fdfcfb]">
            <div className="p-2 sm:p-2.5">
              <div className="font-mono text-[9.5px] sm:text-[10px] uppercase text-[#78776f]">
                recall@{result.config.topK}
              </div>
              <div className="mt-0.5 font-mono text-[14px] sm:text-[16px] font-semibold text-[#0f766e] tabular-nums">
                {(indexComparison.hnswRecallAtK * 100).toFixed(0)}%
              </div>
            </div>
            <div className="p-2 sm:p-2.5">
              <div className="font-mono text-[9.5px] sm:text-[10px] uppercase text-[#78776f]">hnsw evals</div>
              <div className="mt-0.5 font-mono text-[14px] sm:text-[16px] font-semibold text-[#1e4e8c] tabular-nums">
                {indexComparison.hnswDistEvals}
              </div>
            </div>
            <div className="p-2 sm:p-2.5">
              <div className="font-mono text-[9.5px] sm:text-[10px] uppercase text-[#78776f]">exact evals</div>
              <div className="mt-0.5 font-mono text-[14px] sm:text-[16px] font-semibold text-[#171717] tabular-nums">
                {indexComparison.exactDistEvals}
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            {hnswStats.layerCounts
              .map((count, layer) => ({ count, layer }))
              .reverse()
              .map(({ count, layer }) => {
                const pct = hnswStats.nodeCount > 0 ? (count / hnswStats.nodeCount) * 100 : 0;
                return (
                  <div
                    key={layer}
                    className="grid grid-cols-[36px_1fr_64px] items-center gap-2.5 font-mono text-[11px] tabular-nums"
                  >
                    <span className="text-[#52524e]">L{layer}</span>
                    <div className="h-2 bg-[#f0eee8]">
                      <div
                        className="h-full"
                        style={{
                          width: `${Math.max(4, pct)}%`,
                          backgroundColor: layer === 0 ? "#0f766e" : "#1e4e8c",
                        }}
                      />
                    </div>
                    <span className="text-right text-[#171717]">
                      {count} {count === 1 ? "node" : "nodes"}
                    </span>
                  </div>
                );
              })}
          </div>

          {indexComparison.hnswDistEvals >= indexComparison.exactDistEvals && (
            <p className="border-t border-[#efede8] pt-2 font-mono text-[10.5px] leading-relaxed text-[#78776f]">
              Note: with N={hnswStats.nodeCount} vectors, beam search (efSearch ≥ 24) visits the full graph. HNSW reduces evaluations below O(N) only when N ≫ M·efSearch.
            </p>
          )}
        </section>

        <section className="min-w-0 border border-[#e2e0da] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-[#efede8] pb-2">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#52524e]">
              BM25 Term Decomposition
            </h2>
            {topHit && (
              <span className="truncate font-mono text-[10.5px] text-[#0f766e]">
                [1] {topHit.chunk.docTitle}
              </span>
            )}
          </div>

          {!topHit || topHit.bm25Breakdown.length === 0 ? (
            <div className="border border-[#efede8] bg-[#fdfcfb] py-10 text-center font-mono text-[11px] text-[#78776f]">
              no exact lexical matches in passage [1] (ranked by dense similarity)
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[360px] text-left font-mono text-[11.5px] tabular-nums">
                <thead className="border-b border-[#e2e0da] text-[10px] uppercase text-[#78776f]">
                  <tr>
                    <th className="py-1.5 font-normal">term (stem)</th>
                    <th className="py-1.5 text-right font-normal">tf</th>
                    <th className="py-1.5 text-right font-normal">df</th>
                    <th className="py-1.5 text-right font-normal">idf</th>
                    <th className="py-1.5 text-right font-normal">contrib</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f2f0eb]">
                  {topHit.bm25Breakdown.map((t) => (
                    <tr key={t.term}>
                      <td className="py-2 text-[#171717]">
                        {t.rawTerm}
                        {t.term !== t.rawTerm && (
                          <span className="text-[#78776f]"> ({t.term})</span>
                        )}
                      </td>
                      <td className="py-2 text-right text-[#52524e]">{t.tf}</td>
                      <td className="py-2 text-right text-[#52524e]">{t.df}</td>
                      <td className="py-2 text-right text-[#1e4e8c]">{t.idf.toFixed(2)}</td>
                      <td className="py-2 text-right font-semibold text-[#9a5b13]">
                        +{t.score.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="border-t border-[#efede8] pt-2 font-mono text-[10px] text-[#78776f]">
            IDF(t) = ln((N − df + 0.5) / (df + 0.5) + 1)
          </p>
        </section>
      </div>
    </div>
  );
}
