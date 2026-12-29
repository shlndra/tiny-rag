"use client";

import React, { useState } from "react";
import type { RAGQueryResult, RetrievalConfig } from "@/rag/types";
import { HighlightText } from "./HighlightText";

interface AskViewProps {
  query: string;
  onQueryChange: (val: string) => void;
  sampleQueries: Array<{ text: string; offTopic?: boolean }>;
  result: RAGQueryResult | null;
  mounted: boolean;
  config: RetrievalConfig;
  onConfigChange: (next: RetrievalConfig) => void;
  onRunQuery: (overrideQuery?: string) => void;
}

export function AskView({
  query,
  onQueryChange,
  sampleQueries,
  result,
  mounted,
  config,
  onConfigChange,
  onRunQuery,
}: AskViewProps) {
  const [selectedCitation, setSelectedCitation] = useState<number | null>(null);
  const [showPrompt, setShowPrompt] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const handleCopyPrompt = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.answer.promptPreview);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard may be unavailable
    }
  };

  const stages = result
    ? [
        { label: "embed", ms: result.timings.embedQueryMs, color: "#1e4e8c" },
        { label: "bm25", ms: result.timings.bm25Ms, color: "#9a5b13" },
        {
          label: config.indexType === "hnsw" ? "hnsw" : "exact",
          ms: result.timings.vectorSearchMs,
          color: "#0f766e",
        },
        {
          label: config.useMMR ? "rrf+mmr" : "fusion",
          ms: result.timings.fusionAndMMRMs,
          color: "#4c3b9e",
        },
        { label: "cite", ms: result.timings.synthesizeMs, color: "#52524e" },
      ]
    : [];
  const stageSum = Math.max(
    0.01,
    stages.reduce((acc, s) => acc + s.ms, 0)
  );

  return (
    <div className="grid gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
      {/* Left: Query, Profiler, Grounded Synthesis, Retrieved Passages */}
      <div className="min-w-0 space-y-4">
        <section className="border border-[#e2e0da] bg-white p-3.5 sm:p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSelectedCitation(null);
              onRunQuery();
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Enter query against indexed corpus..."
              className="min-w-0 flex-1 border border-[#d8d5ce] bg-[#fdfcfb] px-3 py-2 text-[13px] text-[#171717] placeholder:text-[#9c9990] focus:border-[#171717] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!query.trim()}
              className="shrink-0 border border-[#171717] bg-[#171717] px-4 py-2 text-[12.5px] font-medium text-white transition hover:bg-[#333333] disabled:opacity-40"
            >
              Query
            </button>
          </form>

          <div className="mt-2.5 flex flex-wrap gap-1">
            {sampleQueries.map((sq) => (
              <button
                key={sq.text}
                type="button"
                onClick={() => {
                  onQueryChange(sq.text);
                  setSelectedCitation(null);
                  onRunQuery(sq.text);
                }}
                className={`border px-2 py-0.5 text-left font-mono text-[10.5px] transition ${
                  sq.offTopic
                    ? "border-[#e6c4cc] bg-[#fcf4f6] text-[#9f1239] hover:border-[#9f1239]"
                    : "border-[#e2e0da] bg-[#f9f8f6] text-[#52524e] hover:border-[#b5b1a6] hover:text-[#171717]"
                }`}
              >
                {sq.offTopic ? "[oov] " : ""}
                {sq.text}
              </button>
            ))}
          </div>
        </section>

        {/* Horizontal latency proportion bar */}
        {result && (
          <section className="border border-[#e2e0da] bg-white px-4 py-2.5">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] tabular-nums">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#52524e]">
                {stages.map((s) => (
                  <span key={s.label} className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block h-2 w-2"
                      style={{ backgroundColor: s.color }}
                    />
                    {s.label} {mounted ? `${s.ms.toFixed(2)}ms` : "—"}
                  </span>
                ))}
              </div>
              <span className="font-semibold text-[#171717]">
                total {mounted ? `${result.timings.totalMs.toFixed(2)}ms` : "—"}
              </span>
            </div>
            <div className="flex h-1.5 w-full overflow-hidden bg-[#f0eee8]">
              {mounted &&
                stages.map((s) => (
                  <div
                    key={s.label}
                    style={{
                      width: `${Math.max(s.ms > 0 ? 2 : 0, (s.ms / stageSum) * 100)}%`,
                      backgroundColor: s.color,
                    }}
                  />
                ))}
            </div>
          </section>
        )}

        {/* Grounded Answer / Abstention */}
        {result && (
          <section
            className={`border p-4 ${
              result.answer.abstained
                ? "border-[#e6c4cc] bg-[#fcf4f6]"
                : "border-[#bddfd9] bg-white"
            }`}
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-2">
              <span
                className={`font-mono text-[11px] font-semibold uppercase tracking-[0.06em] ${
                  result.answer.abstained ? "text-[#9f1239]" : "text-[#0f766e]"
                }`}
              >
                {result.answer.abstained
                  ? "Abstained · Grounding Check Failed"
                  : "Extractive Grounded Synthesis"}
              </span>

              <div className="flex flex-wrap items-center gap-3 font-mono text-[10.5px] text-[#52524e] tabular-nums">
                {!result.answer.abstained && (
                  <span className="text-[#0f766e]">
                    support={(result.answer.groundednessScore * 100).toFixed(0)}%
                  </span>
                )}
                <span>max_cos={result.answer.maxDenseSim.toFixed(2)}</span>
                <span>ctx={result.answer.contextTokensUsed}w</span>
              </div>
            </div>

            {result.answer.abstained ? (
              <div className="space-y-1">
                <p className="text-[13.5px] leading-relaxed text-[#171717]">{result.answer.text}</p>
                {result.answer.abstainReason && (
                  <p className="font-mono text-[11px] text-[#9f1239]">
                    {result.answer.abstainReason}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-[14.5px] leading-[1.75] text-[#171717]">
                  {result.answer.sentences.map((sent, idx) => (
                    <span key={idx}>
                      {sent.text}{" "}
                      {sent.citations.map((num) => (
                        <button
                          key={`${idx}-${num}`}
                          type="button"
                          onClick={() =>
                            setSelectedCitation(selectedCitation === num ? null : num)
                          }
                          className={`mx-0.5 inline-flex h-[17px] min-w-[18px] items-center justify-center border px-1 font-mono text-[10px] font-medium align-baseline transition ${
                            selectedCitation === num
                              ? "border-[#0f766e] bg-[#0f766e] text-white"
                              : "border-[#bddfd9] bg-[#f0f9f7] text-[#0f766e] hover:border-[#0f766e]"
                          }`}
                        >
                          {num}
                        </button>
                      ))}{" "}
                    </span>
                  ))}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#efede8] pt-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-[#52524e]">
                    {result.answer.citations.map((c) => (
                      <button
                        key={c.citationNumber}
                        type="button"
                        onClick={() =>
                          setSelectedCitation(
                            selectedCitation === c.citationNumber ? null : c.citationNumber
                          )
                        }
                        className="border border-[#e2e0da] bg-[#f9f8f6] px-1.5 py-0.5 text-[#171717] hover:border-[#0f766e]"
                      >
                        <span className="text-[#0f766e]">[{c.citationNumber}]</span> {c.docTitle}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowPrompt((v) => !v)}
                    className="font-mono text-[11px] text-[#1e4e8c] underline decoration-[#b7cde6] underline-offset-4 hover:text-[#171717]"
                  >
                    {showPrompt ? "hide prompt" : "inspect prompt payload"}
                  </button>
                </div>

                {showPrompt && (
                  <div className="border border-[#e2e0da] bg-[#fdfcfb] p-3 space-y-2">
                    <div className="flex items-center justify-between border-b border-[#efede8] pb-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#78776f]">
                        LLM Context Payload
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyPrompt()}
                        className="border border-[#d8d5ce] bg-white px-2 py-0.5 font-mono text-[10px] text-[#171717] hover:bg-[#f3f2ee]"
                      >
                        {copied ? "copied" : "copy"}
                      </button>
                    </div>
                    <pre className="max-h-[220px] overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[#52524e]">
                      {result.answer.promptPreview}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Retrieved Passages */}
        {result && (
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
              <h2 className="uppercase tracking-[0.06em] text-[#52524e]">
                Retrieved Passages ({result.retrieved.length})
              </h2>
              <span className="text-[#78776f] tabular-nums">
                {config.indexType === "hnsw"
                  ? `hnsw recall@${config.topK}=${(result.indexComparison.hnswRecallAtK * 100).toFixed(0)}% (${result.indexComparison.hnswDistEvals}/${result.indexComparison.exactDistEvals} evals)`
                  : `exact scan (${result.indexComparison.exactDistEvals} evals)`}
              </span>
            </div>

            <div className="divide-y divide-[#e2e0da] border border-[#e2e0da] bg-white">
              {result.retrieved.map((hit) => {
                const isHighlighted = selectedCitation === hit.citationNumber;
                return (
                  <article
                    key={hit.chunk.id}
                    onClick={() =>
                      setSelectedCitation(
                        selectedCitation === hit.citationNumber ? null : hit.citationNumber
                      )
                    }
                    className={`cursor-pointer p-4 transition ${
                      isHighlighted ? "bg-[#f0f9f7]" : "hover:bg-[#fafaf8]"
                    }`}
                  >
                    <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                      <div className="min-w-0 break-words">
                        <span className="mr-2 font-mono text-[11.5px] font-semibold text-[#0f766e]">
                          [{hit.citationNumber}]
                        </span>
                        <span className="text-[13.5px] font-semibold text-[#171717]">
                          {hit.chunk.docTitle}
                        </span>
                        <span className="ml-0 sm:ml-2 block sm:inline font-mono text-[10.5px] text-[#78776f]">
                          {hit.chunk.section} · {hit.chunk.tokenCount}w [{hit.chunk.startChar}:{hit.chunk.endChar}]
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 font-mono text-[10.5px] tabular-nums">
                        <span className="text-[#1e4e8c]">
                          cos={hit.denseScore.toFixed(2)}
                          {hit.denseRank ? `(#${hit.denseRank})` : ""}
                        </span>
                        <span className="text-[#9a5b13]">
                          bm25={hit.bm25Score.toFixed(2)}
                          {hit.bm25Rank ? `(#${hit.bm25Rank})` : ""}
                        </span>
                        <span className="text-[#4c3b9e]">
                          rrf={hit.rrfScore.toFixed(4)}
                        </span>
                      </div>
                    </div>

                    <p className="text-[13px] leading-relaxed text-[#3a3a37]">
                      <HighlightText text={hit.chunk.text} queryTerms={result.queryTerms} />
                    </p>
                  </article>
                );
              })}
            </div>

            {result.suppressedCandidates.length > 0 && (
              <div className="border border-[#e2e0da] bg-[#f9f8f6] px-3.5 py-2.5 space-y-1">
                <div className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#78776f]">
                  Suppressed Candidates
                </div>
                {result.suppressedCandidates.map((s) => (
                  <div
                    key={s.chunk.id}
                    className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#52524e]"
                  >
                    <span className="truncate">
                      {s.chunk.docTitle} / {s.chunk.section}
                    </span>
                    <span className="min-w-0 break-words text-[#78776f]">{s.reason}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Right: Retrieval Configuration */}
      <aside className="min-w-0">
        <section className="lg:sticky lg:top-6 border border-[#e2e0da] bg-white p-4 space-y-4">
          <h2 className="border-b border-[#efede8] pb-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#52524e]">
            Retriever Parameters
          </h2>

          <div className="space-y-1.5">
            <span className="font-mono text-[10.5px] text-[#78776f]">fusion_mode</span>
            <div className="grid grid-cols-2 gap-1 font-mono text-[11px]">
              {[
                { id: "hybrid_rrf" as const, label: "hybrid_rrf" },
                { id: "hybrid_linear" as const, label: "linear" },
                { id: "dense" as const, label: "dense_svd" },
                { id: "bm25" as const, label: "bm25_only" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onConfigChange({ ...config, mode: m.id })}
                  className={`border px-2 py-1.5 text-center transition ${
                    config.mode === m.id
                      ? "border-[#171717] bg-[#171717] text-white"
                      : "border-[#e2e0da] bg-[#f9f8f6] text-[#52524e] hover:border-[#b5b1a6]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between font-mono text-[11px]">
            <span className="text-[#52524e]">vector_index</span>
            <div className="flex border border-[#d8d5ce] text-[10.5px]">
              <button
                type="button"
                onClick={() => onConfigChange({ ...config, indexType: "hnsw" })}
                className={`px-2 py-0.5 ${
                  config.indexType === "hnsw" ? "bg-[#0f766e] text-white" : "text-[#52524e]"
                }`}
              >
                hnsw
              </button>
              <button
                type="button"
                onClick={() => onConfigChange({ ...config, indexType: "exact" })}
                className={`px-2 py-0.5 ${
                  config.indexType === "exact" ? "bg-[#0f766e] text-white" : "text-[#52524e]"
                }`}
              >
                exact
              </button>
            </div>
          </div>

          <div className="space-y-3.5 font-mono text-[11px]">
            <div className="space-y-1">
              <div className="flex justify-between tabular-nums">
                <span className="text-[#52524e]">top_k</span>
                <span className="text-[#171717]">{config.topK}</span>
              </div>
              <input
                type="range"
                min={1}
                max={8}
                step={1}
                value={config.topK}
                onChange={(e) => onConfigChange({ ...config, topK: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            {(config.mode === "hybrid_rrf" || config.mode === "hybrid_linear") && (
              <div className="space-y-1">
                <div className="flex justify-between tabular-nums">
                  <span className="text-[#9a5b13]">bm25</span>
                  <span className="text-[#171717]">
                    {Math.round((1 - config.denseWeight) * 100)}/{Math.round(config.denseWeight * 100)}
                  </span>
                  <span className="text-[#1e4e8c]">dense</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={config.denseWeight}
                  onChange={(e) =>
                    onConfigChange({ ...config, denseWeight: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>
            )}

            <div className="space-y-1.5 border-t border-[#efede8] pt-3">
              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-[#52524e]">mmr_rerank</span>
                <input
                  type="checkbox"
                  checked={config.useMMR}
                  onChange={(e) => onConfigChange({ ...config, useMMR: e.target.checked })}
                  className="accent-[#0f766e]"
                />
              </label>
              {config.useMMR && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[10.5px] tabular-nums">
                    <span className="text-[#78776f]">diverse</span>
                    <span className="text-[#171717]">λ={config.mmrLambda.toFixed(2)}</span>
                    <span className="text-[#78776f]">relevant</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1}
                    step={0.04}
                    value={config.mmrLambda}
                    onChange={(e) =>
                      onConfigChange({ ...config, mmrLambda: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1">
              <div className="flex justify-between tabular-nums">
                <span className="text-[#52524e]">abstain_min_cos</span>
                <span className="text-[#171717]">{config.abstentionThreshold.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.75}
                step={0.02}
                value={config.abstentionThreshold}
                onChange={(e) =>
                  onConfigChange({ ...config, abstentionThreshold: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-[#efede8] pt-3">
              <div className="space-y-1">
                <div className="flex justify-between text-[10.5px] tabular-nums">
                  <span className="text-[#78776f]">k1</span>
                  <span className="text-[#171717]">{config.bm25K1.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.5}
                  step={0.1}
                  value={config.bm25K1}
                  onChange={(e) => onConfigChange({ ...config, bm25K1: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[10.5px] tabular-nums">
                  <span className="text-[#78776f]">b</span>
                  <span className="text-[#171717]">{config.bm25B.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={config.bm25B}
                  onChange={(e) => onConfigChange({ ...config, bm25B: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-[#efede8] pt-3 font-mono text-[10px] leading-relaxed text-[#78776f]">
            <div>rrf(d) = Σ wᵢ / ({config.rrfK} + rankᵢ(d))</div>
            <div>mmr(d) = λ·rel(d) − (1−λ)·max sim(d, s)</div>
          </div>
        </section>
      </aside>
    </div>
  );
}
