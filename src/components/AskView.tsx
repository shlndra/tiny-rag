"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Search,
  ShieldCheck,
  Sliders,
} from "lucide-react";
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
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(290px,1fr)]">
      {/* Left Column: Query Bar, Pipeline Trace, Grounded Answer, Retrieved Context */}
      <div className="space-y-4">
        {/* Query Box */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#10131b] p-5 shadow-2xl shadow-black/25">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSelectedCitation(null);
              onRunQuery();
            }}
            className="flex gap-2.5"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#666e82]" />
              <input
                type="text"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder="Ask a question grounded in your indexed documents…"
                className="w-full rounded-xl border border-white/[0.1] bg-[#090b10] py-3 pl-10 pr-4 text-sm text-[#f2efe9] placeholder:text-[#5b6275] focus:border-[#38bdf8]/60 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!query.trim()}
              className="shrink-0 rounded-xl bg-[#38bdf8] px-5 py-3 text-sm font-semibold text-[#090b10] transition hover:bg-[#5ecbfa] disabled:opacity-40"
            >
              Retrieve
            </button>
          </form>

          {/* Starter Query Chips */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {sampleQueries.map((sq) => (
              <button
                key={sq.text}
                type="button"
                onClick={() => {
                  onQueryChange(sq.text);
                  setSelectedCitation(null);
                  onRunQuery(sq.text);
                }}
                className={`rounded-lg border px-2.5 py-1 text-left text-[11px] transition ${
                  sq.offTopic
                    ? "border-[#f26c7d]/30 bg-[#f26c7d]/[0.07] text-[#f69aa6] hover:border-[#f26c7d]/60"
                    : "border-white/[0.08] bg-[#151924] text-[#b8bfce] hover:border-[#38bdf8]/40 hover:text-[#f2efe9]"
                }`}
              >
                {sq.offTopic ? "Off-topic test: " : ""}
                {sq.text}
              </button>
            ))}
          </div>
        </div>

        {/* Live Stage Timing Trace */}
        {result && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/[0.07] bg-[#10131b] px-4 py-2.5 font-mono text-[10.5px]">
            <span className="text-[#666e82] mr-1">pipeline</span>
            {[
              { label: "Embed", ms: result.timings.embedQueryMs, color: "text-[#38bdf8]" },
              { label: "BM25", ms: result.timings.bm25Ms, color: "text-[#f09a4e]" },
              {
                label: config.indexType === "hnsw" ? "HNSW" : "Exact",
                ms: result.timings.vectorSearchMs,
                color: "text-[#38bdf8]",
              },
              {
                label: config.useMMR ? "RRF+MMR" : "Fusion",
                ms: result.timings.fusionAndMMRMs,
                color: "text-[#a78bfa]",
              },
              { label: "Cite", ms: result.timings.synthesizeMs, color: "text-[#3fd1a0]" },
            ].map((stage, i) => (
              <React.Fragment key={stage.label}>
                {i > 0 && <span className="text-[#4a5163]">→</span>}
                <span className="rounded bg-[#151924] px-2 py-0.5 text-[#c7cdd9]">
                  {stage.label}{" "}
                  <span className={stage.color}>{mounted ? `${stage.ms.toFixed(2)}ms` : "—"}</span>
                </span>
              </React.Fragment>
            ))}
            <span className="ml-auto text-[#939bae]">
              total{" "}
              <span className="text-[#f2efe9] font-semibold">
                {mounted ? `${result.timings.totalMs.toFixed(2)}ms` : "—"}
              </span>
            </span>
          </div>
        )}

        {/* Grounded Answer Card */}
        {result && (
          <div
            className={`rounded-2xl border p-5 ${
              result.answer.abstained
                ? "border-[#f26c7d]/35 bg-[#f26c7d]/[0.06]"
                : "border-[#3fd1a0]/25 bg-[#10131b]"
            }`}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {result.answer.abstained ? (
                  <>
                    <AlertTriangle className="h-4 w-4 text-[#f26c7d]" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#f69aa6]">
                      Abstained — Guardrail Triggered
                    </span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4 text-[#3fd1a0]" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#3fd1a0]">
                      Grounded Answer
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px]">
                {!result.answer.abstained && (
                  <span className="rounded-full border border-[#3fd1a0]/35 bg-[#3fd1a0]/10 px-2.5 py-0.5 text-[#7fe3bf]">
                    groundedness {(result.answer.groundednessScore * 100).toFixed(0)}%
                  </span>
                )}
                <span className="rounded-full border border-white/[0.1] bg-[#151924] px-2.5 py-0.5 text-[#939bae]">
                  max cos {result.answer.maxDenseSim.toFixed(2)}
                </span>
                <span className="rounded-full border border-white/[0.1] bg-[#151924] px-2.5 py-0.5 text-[#939bae]">
                  {result.answer.contextTokensUsed} ctx words
                </span>
              </div>
            </div>

            {result.answer.abstained ? (
              <div className="space-y-1.5">
                <p className="text-sm leading-relaxed text-[#f2efe9]">{result.answer.text}</p>
                {result.answer.abstainReason && (
                  <p className="font-mono text-[11px] text-[#f69aa6]/90">
                    {result.answer.abstainReason}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-[15px] leading-[1.75] text-[#f2efe9]">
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
                          className={`mx-0.5 inline-flex h-[18px] min-w-[20px] items-center justify-center rounded px-1 font-mono text-[10px] font-semibold align-baseline transition ${
                            selectedCitation === num
                              ? "bg-[#3fd1a0] text-[#090b10]"
                              : "bg-[#3fd1a0]/20 text-[#7fe3bf] hover:bg-[#3fd1a0]/35"
                          }`}
                        >
                          {num}
                        </button>
                      ))}{" "}
                    </span>
                  ))}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#939bae]">
                    <span>Cited sources:</span>
                    {result.answer.citations.map((c) => (
                      <button
                        key={c.citationNumber}
                        type="button"
                        onClick={() =>
                          setSelectedCitation(
                            selectedCitation === c.citationNumber ? null : c.citationNumber
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#151924] px-2 py-0.5 font-mono text-[10.5px] text-[#d9dce5] hover:border-[#3fd1a0]/45"
                      >
                        <span className="text-[#3fd1a0]">[{c.citationNumber}]</span> {c.docTitle}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowPrompt((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#38bdf8] hover:text-[#6fd1fc]"
                  >
                    {showPrompt ? "Hide" : "Inspect"} LLM Prompt
                    {showPrompt ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {showPrompt && (
                  <div className="rounded-xl border border-white/[0.08] bg-[#090b10] p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[#666e82]">
                        Assembled Prompt Context Window
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyPrompt()}
                        className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-[#151924] px-2 py-1 font-mono text-[10px] text-[#d9dce5] hover:text-[#f2efe9]"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3 w-3 text-[#3fd1a0]" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="max-h-[220px] overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[#b8bfce]">
                      {result.answer.promptPreview}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Retrieved Context Passages */}
        {result && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#38bdf8]" />
                <h2 className="text-xs font-medium uppercase tracking-wider text-[#939bae]">
                  Retrieved Context Passages ({result.retrieved.length})
                </h2>
              </div>
              <span className="font-mono text-[11px] text-[#666e82]">
                {config.indexType === "hnsw"
                  ? `HNSW recall@${config.topK}: ${(result.indexComparison.hnswRecallAtK * 100).toFixed(0)}% (${result.indexComparison.hnswDistEvals}/${result.indexComparison.exactDistEvals} dist evals)`
                  : `Exact brute-force (${result.indexComparison.exactDistEvals} dist evals)`}
              </span>
            </div>

            {result.retrieved.map((hit) => {
              const isHighlighted = selectedCitation === hit.citationNumber;
              return (
                <div
                  key={hit.chunk.id}
                  onClick={() =>
                    setSelectedCitation(
                      selectedCitation === hit.citationNumber ? null : hit.citationNumber
                    )
                  }
                  className={`cursor-pointer rounded-2xl border p-4 transition ${
                    isHighlighted
                      ? "border-[#3fd1a0]/60 bg-[#3fd1a0]/[0.06]"
                      : "border-white/[0.08] bg-[#10131b] hover:border-white/[0.16]"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex h-6 min-w-[26px] items-center justify-center rounded-md bg-[#3fd1a0]/20 px-1.5 font-mono text-xs font-semibold text-[#7fe3bf]">
                        [{hit.citationNumber}]
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#f2efe9]">
                          {hit.chunk.docTitle}
                        </div>
                        <div className="truncate text-[11px] text-[#8e95a6]">
                          {hit.chunk.section} · {hit.chunk.tokenCount} words · chars {hit.chunk.startChar}–{hit.chunk.endChar}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px]">
                      <span className="rounded-md bg-[#38bdf8]/12 px-2 py-0.5 text-[#7dd3fc]">
                        cos {hit.denseScore.toFixed(2)} {hit.denseRank ? `#${hit.denseRank}` : ""}
                      </span>
                      <span className="rounded-md bg-[#f09a4e]/12 px-2 py-0.5 text-[#f7be85]">
                        bm25 {hit.bm25Score.toFixed(2)} {hit.bm25Rank ? `#${hit.bm25Rank}` : "—"}
                      </span>
                      <span className="rounded-md bg-[#a78bfa]/15 px-2 py-0.5 text-[#c4b5fd]">
                        rrf {hit.rrfScore.toFixed(4)}
                      </span>
                    </div>
                  </div>

                  <p className="text-[13px] leading-relaxed text-[#cfd4e0]">
                    <HighlightText text={hit.chunk.text} queryTerms={result.queryTerms} />
                  </p>
                </div>
              );
            })}

            {result.suppressedCandidates.length > 0 && (
              <div className="rounded-xl border border-white/[0.06] bg-[#0c0f16] p-3.5 space-y-2">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#666e82]">
                  Filtered / Suppressed Candidates
                </div>
                {result.suppressedCandidates.map((s) => (
                  <div
                    key={s.chunk.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8e95a6]"
                  >
                    <span className="truncate">
                      {s.chunk.docTitle} › <span className="text-[#b8bfce]">{s.chunk.section}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10.5px] text-[#a78bfa]">
                      {s.reason}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Column: Live Retrieval Pipeline Controls */}
      <aside className="space-y-4">
        <div className="sticky top-[74px] rounded-2xl border border-white/[0.08] bg-[#10131b] p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#38bdf8]" />
            <h2 className="text-xs font-medium uppercase tracking-wider text-[#939bae]">
              Retrieval Controls
            </h2>
          </div>

          {/* Retrieval Mode */}
          <div className="space-y-2">
            <span className="text-xs text-[#939bae]">Fusion Strategy</span>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: "hybrid_rrf" as const, label: "Hybrid RRF" },
                { id: "hybrid_linear" as const, label: "Weighted Linear" },
                { id: "dense" as const, label: "Dense SVD" },
                { id: "bm25" as const, label: "BM25 Only" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onConfigChange({ ...config, mode: m.id })}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                    config.mode === m.id
                      ? "border-[#a78bfa]/55 bg-[#a78bfa]/15 text-[#ddd6fe]"
                      : "border-white/[0.08] bg-[#151924] text-[#939bae] hover:text-[#f2efe9]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Vector Index Toggle */}
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#939bae]">Vector Index</span>
            <div className="flex rounded-lg border border-white/[0.08] bg-[#090b10] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => onConfigChange({ ...config, indexType: "hnsw" })}
                className={`rounded-md px-2.5 py-1 transition ${
                  config.indexType === "hnsw" ? "bg-[#1b202e] text-[#38bdf8] font-medium" : "text-[#7b8396]"
                }`}
              >
                HNSW
              </button>
              <button
                type="button"
                onClick={() => onConfigChange({ ...config, indexType: "exact" })}
                className={`rounded-md px-2.5 py-1 transition ${
                  config.indexType === "exact" ? "bg-[#1b202e] text-[#38bdf8] font-medium" : "text-[#7b8396]"
                }`}
              >
                Exact
              </button>
            </div>
          </div>

          {/* Sliders */}
          <div className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#939bae]">Top-K Chunks</span>
                <span className="font-mono text-[#f2efe9]">{config.topK}</span>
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
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#f09a4e]">BM25</span>
                  <span className="font-mono text-[#c7cdd9]">
                    {Math.round((1 - config.denseWeight) * 100)}% / {Math.round(config.denseWeight * 100)}%
                  </span>
                  <span className="text-[#38bdf8]">Dense</span>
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

            <div className="space-y-2">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[#939bae]">MMR Diversity Re-Rank</span>
                <input
                  type="checkbox"
                  checked={config.useMMR}
                  onChange={(e) => onConfigChange({ ...config, useMMR: e.target.checked })}
                  className="accent-[#38bdf8]"
                />
              </label>
              {config.useMMR && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#666e82]">Diverse</span>
                    <span className="font-mono text-[#f2efe9]">λ = {config.mmrLambda.toFixed(2)}</span>
                    <span className="text-[#666e82]">Relevant</span>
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

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#939bae]">Abstention Threshold</span>
                <span className="font-mono text-[#f2efe9]">
                  {config.abstentionThreshold.toFixed(2)}
                </span>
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

            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-white/[0.06]">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#7b8396]">BM25 k1</span>
                  <span className="font-mono text-[#d9dce5]">{config.bm25K1.toFixed(1)}</span>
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
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#7b8396]">BM25 b</span>
                  <span className="font-mono text-[#d9dce5]">{config.bm25B.toFixed(2)}</span>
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
        </div>
      </aside>
    </div>
  );
}
