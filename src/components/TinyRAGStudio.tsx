"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  BookOpen,
  Compass,
  Github,
  Search,
} from "lucide-react";
import { runEvaluationSuite } from "@/rag/evaluator";
import { KNOWLEDGE_BASES } from "@/rag/knowledge-bases";
import {
  DEFAULT_CHUNK_CONFIG,
  DEFAULT_RETRIEVAL_CONFIG,
  RAGPipeline,
} from "@/rag/pipeline";
import type {
  ChunkConfig,
  KnowledgeBaseId,
  RetrievalConfig,
  SourceDocument,
  StrategyEvalMetrics,
} from "@/rag/types";
import { AskView } from "./AskView";
import { DocumentsView } from "./DocumentsView";
import { EvalView } from "./EvalView";
import { VectorsView } from "./VectorsView";

type TabId = "ask" | "vectors" | "documents" | "eval";

export function TinyRAGStudio() {
  const [activeTab, setActiveTab] = useState<TabId>("ask");
  const [activeKbId, setActiveKbId] = useState<KnowledgeBaseId>("rag_handbook");
  const [documents, setDocuments] = useState<SourceDocument[]>(
    KNOWLEDGE_BASES[0].documents
  );
  const [chunkConfig, setChunkConfig] = useState<ChunkConfig>(DEFAULT_CHUNK_CONFIG);
  const [retrievalConfig, setRetrievalConfig] = useState<RetrievalConfig>(
    DEFAULT_RETRIEVAL_CONFIG
  );
  const [queryInput, setQueryInput] = useState<string>(
    KNOWLEDGE_BASES[0].sampleQueries[0].text
  );
  const [submittedQuery, setSubmittedQuery] = useState<string>(
    KNOWLEDGE_BASES[0].sampleQueries[0].text
  );
  const [mounted, setMounted] = useState(false);
  const [evalResults, setEvalResults] = useState<StrategyEvalMetrics[] | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activeKb = useMemo(
    () => KNOWLEDGE_BASES.find((kb) => kb.id === activeKbId) ?? KNOWLEDGE_BASES[0],
    [activeKbId]
  );

  // Build / re-index full pipeline cleanly whenever docs or chunking change
  const pipeline = useMemo(
    () => new RAGPipeline(documents, chunkConfig, retrievalConfig.embeddingDims),
    [documents, chunkConfig, retrievalConfig.embeddingDims]
  );

  // Run query reactively on pipeline or config change
  const queryResult = useMemo(() => {
    if (!submittedQuery.trim()) return null;
    return pipeline.query(submittedQuery, retrievalConfig);
  }, [pipeline, submittedQuery, retrievalConfig]);

  const handleSwitchKB = (id: KnowledgeBaseId) => {
    const kb = KNOWLEDGE_BASES.find((k) => k.id === id);
    if (!kb) return;
    setActiveKbId(id);
    setDocuments(kb.documents);
    setQueryInput(kb.sampleQueries[0].text);
    setSubmittedQuery(kb.sampleQueries[0].text);
    setEvalResults(null);
  };

  const handleRunQuery = (override?: string) => {
    const q = (override ?? queryInput).trim();
    if (!q) return;
    setSubmittedQuery(q);
  };

  const handleRunEval = () => {
    const metrics = runEvaluationSuite(pipeline, activeKb.evalSuite, retrievalConfig);
    setEvalResults(metrics);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#090b10]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#38bdf8]/40 bg-gradient-to-br from-[#38bdf8]/25 to-[#a78bfa]/25 font-mono text-sm font-bold text-[#7dd3fc]">
              R
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-[#f2efe9]">
                  tiny-rag
                </h1>
                <span className="hidden sm:inline-flex items-center rounded-full border border-white/[0.1] bg-[#151924] px-2.5 py-0.5 font-mono text-[10.5px] text-[#939bae]">
                  {documents.length} docs · {pipeline.chunks.length} chunks · {pipeline.embedder.dims}D SVD
                </span>
              </div>
              <p className="text-[11px] text-[#6d758a]">
                BM25 + SVD + HNSW + RRF + MMR built from scratch in TypeScript · zero API keys
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-white/[0.08] bg-[#10131b] p-1">
              {KNOWLEDGE_BASES.map((kb) => (
                <button
                  key={kb.id}
                  type="button"
                  onClick={() => handleSwitchKB(kb.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    activeKbId === kb.id
                      ? "bg-[#1d2333] text-[#f2efe9] shadow-sm"
                      : "text-[#8e95a6] hover:text-[#f2efe9]"
                  }`}
                >
                  {kb.label}
                </button>
              ))}
            </div>

            <a
              href="https://github.com/shlndra/tiny-rag"
              target="_blank"
              rel="noreferrer"
              title="View source on GitHub"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#10131b] text-[#939bae] transition hover:border-white/20 hover:text-[#f2efe9]"
            >
              <Github className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 space-y-6">
        {/* Tabs + Live Index Specs */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex flex-wrap rounded-xl border border-white/[0.08] bg-[#10131b] p-1">
            {[
              { id: "ask" as const, label: "Ask", icon: Search },
              { id: "vectors" as const, label: "Vectors & HNSW", icon: Compass },
              { id: "documents" as const, label: "Documents & Chunks", icon: BookOpen },
              { id: "eval" as const, label: "Evaluate", icon: BarChart3 },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-[#38bdf8]/15 text-[#7dd3fc] ring-1 ring-[#38bdf8]/35"
                      : "text-[#939bae] hover:text-[#f2efe9]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="font-mono text-[11px] text-[#7b8396]">
            {chunkConfig.strategy} · {chunkConfig.chunkSize}w/{chunkConfig.overlap}w · index{" "}
            <span className="text-[#3fd1a0]">
              {mounted ? `${pipeline.indexTimeMs.toFixed(1)}ms` : "—"}
            </span>
          </div>
        </div>

        {activeTab === "ask" && (
          <AskView
            query={queryInput}
            onQueryChange={setQueryInput}
            sampleQueries={activeKb.sampleQueries}
            result={queryResult}
            mounted={mounted}
            config={retrievalConfig}
            onConfigChange={setRetrievalConfig}
            onRunQuery={handleRunQuery}
          />
        )}

        {activeTab === "vectors" && <VectorsView result={queryResult} />}

        {activeTab === "documents" && (
          <DocumentsView
            documents={documents}
            chunks={pipeline.chunks}
            chunkConfig={chunkConfig}
            indexTimeMs={pipeline.indexTimeMs}
            onChunkConfigChange={(cfg) => {
              setChunkConfig(cfg);
              setEvalResults(null);
            }}
            onAddDocument={(doc) => {
              setDocuments((prev) => [...prev, doc]);
              setEvalResults(null);
            }}
            onDeleteDocument={(id) => {
              setDocuments((prev) => prev.filter((d) => d.id !== id));
              setEvalResults(null);
            }}
          />
        )}

        {activeTab === "eval" && (
          <EvalView
            evalSuite={activeKb.evalSuite}
            results={evalResults}
            topK={retrievalConfig.topK}
            onRunEval={handleRunEval}
          />
        )}
      </main>

      <footer className="border-t border-white/[0.06] py-4">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2 px-4 text-[11px] text-[#666e82] sm:px-6">
          <span className="font-mono">
            Chunking, BM25, TF-IDF + SVD, HNSW, RRF, MMR &amp; citations run 100% client-side in TypeScript.
          </span>
          <a
            href="https://github.com/shlndra/tiny-rag"
            target="_blank"
            rel="noreferrer"
            className="hover:text-[#f2efe9] transition"
          >
            github.com/shlndra/tiny-rag
          </a>
        </div>
      </footer>
    </div>
  );
}
