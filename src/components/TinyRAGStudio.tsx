"use client";

import React, { useEffect, useMemo, useState } from "react";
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

  const pipeline = useMemo(
    () => new RAGPipeline(documents, chunkConfig, retrievalConfig.embeddingDims),
    [documents, chunkConfig, retrievalConfig.embeddingDims]
  );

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
    setEvalResults(runEvaluationSuite(pipeline, activeKb.evalSuite, retrievalConfig));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f9f8f6] text-[#171717]">
      <header className="border-b border-[#e2e0da] bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2.5 px-3.5 py-3 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
            <h1 className="font-mono text-[14.5px] font-semibold tracking-tight text-[#171717]">
              <span className="font-normal text-[#78776f]">shlndra/</span>tiny-rag
            </h1>
            <span className="font-mono text-[10.5px] sm:text-[11px] text-[#78776f]">
              BM25 + TF-IDF/SVD + HNSW + RRF/MMR · TypeScript
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 font-mono text-[11px]">
            <div className="flex flex-wrap border border-[#d8d5ce]">
              {KNOWLEDGE_BASES.map((kb) => (
                <button
                  key={kb.id}
                  type="button"
                  onClick={() => handleSwitchKB(kb.id)}
                  className={`px-2.5 py-1.5 sm:py-1 transition ${
                    activeKbId === kb.id
                      ? "bg-[#171717] text-white"
                      : "text-[#52524e] hover:bg-[#f3f2ee] hover:text-[#171717]"
                  }`}
                >
                  {kb.id === "rag_handbook"
                    ? "rag"
                    : kb.id === "system_design"
                    ? "sysdesign"
                    : "product"}
                </button>
              ))}
            </div>
            <a
              href="https://github.com/shlndra/tiny-rag"
              target="_blank"
              rel="noreferrer"
              className="px-1.5 py-1 text-[#52524e] underline decoration-[#cfcbc2] underline-offset-4 hover:text-[#171717]"
            >
              source
            </a>
          </div>
        </div>

        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-[#efede8] px-3.5 sm:px-6">
          <nav className="flex max-w-full gap-4 overflow-x-auto whitespace-nowrap sm:gap-5" aria-label="Workspace sections">
            {[
              { id: "ask" as const, label: "Query" },
              { id: "vectors" as const, label: "Vector Index" },
              { id: "documents" as const, label: "Corpus & Chunking" },
              { id: "eval" as const, label: "Evaluation" },
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`border-b-2 py-2.5 text-[13px] font-medium transition ${
                    active
                      ? "border-[#0f766e] text-[#171717]"
                      : "border-transparent text-[#78776f] hover:text-[#171717]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="py-1.5 sm:py-2 font-mono text-[10.5px] sm:text-[11px] leading-relaxed text-[#52524e] tabular-nums">
            {documents.length} docs · {pipeline.chunks.length} chunks · {pipeline.embedder.dims}D SVD ·{" "}
            {chunkConfig.strategy} ({chunkConfig.chunkSize}w/{chunkConfig.overlap}w) · index{" "}
            <span className="text-[#0f766e]">
              {mounted ? `${pipeline.indexTimeMs.toFixed(1)}ms` : "—"}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-3.5 py-4 sm:px-6 sm:py-5">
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

      <footer className="border-t border-[#e2e0da] bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 px-4 py-3 font-mono text-[10.5px] text-[#78776f] sm:px-6">
          <span>
            Okapi BM25 · TF-IDF/LSA SVD · HNSW graph · RRF + MMR · citation grounding · MIT License
          </span>
          <a
            href="https://github.com/shlndra/tiny-rag"
            target="_blank"
            rel="noreferrer"
            className="hover:text-[#171717]"
          >
            github.com/shlndra/tiny-rag
          </a>
        </div>
      </footer>
    </div>
  );
}
