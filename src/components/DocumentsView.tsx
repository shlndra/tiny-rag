"use client";

import React, { useRef, useState } from "react";
import type { Chunk, ChunkConfig, ChunkStrategy, SourceDocument } from "@/rag/types";

interface DocumentsViewProps {
  documents: SourceDocument[];
  chunks: Chunk[];
  chunkConfig: ChunkConfig;
  indexTimeMs: number;
  onChunkConfigChange: (next: ChunkConfig) => void;
  onAddDocument: (doc: SourceDocument) => void;
  onDeleteDocument: (id: string) => void;
}

export function DocumentsView({
  documents,
  chunks,
  chunkConfig,
  indexTimeMs,
  onChunkConfigChange,
  onAddDocument,
  onDeleteDocument,
}: DocumentsViewProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Custom");
  const [content, setContent] = useState("");
  const [selectedDocFilter, setSelectedDocFilter] = useState<string>("all");
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || content.trim().length < 20) return;
    onAddDocument({
      id: `custom_${Date.now()}`,
      title: title.trim(),
      category: category.trim() || "Custom",
      content: content.trim(),
    });
    setTitle("");
    setContent("");
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onAddDocument({
        id: `upload_${Date.now()}`,
        title: file.name.replace(/\.(txt|md|json)$/i, ""),
        category: "Uploaded",
        content: text.trim(),
      });
    } finally {
      e.target.value = "";
    }
  };

  const visibleChunks =
    selectedDocFilter === "all"
      ? chunks
      : chunks.filter((c) => c.docId === selectedDocFilter);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      <div className="min-w-0 space-y-4">
        <section className="min-w-0 border border-[#e2e0da] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#efede8] pb-2">
            <div>
              <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#52524e]">
                Source Corpus ({documents.length})
              </h2>
              <p className="font-mono text-[10.5px] text-[#78776f] tabular-nums">
                {chunks.length} chunks · indexed in {indexTimeMs.toFixed(1)}ms
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="border border-[#d8d5ce] bg-[#f9f8f6] px-2.5 py-1 font-mono text-[11px] text-[#171717] hover:border-[#b5b1a6]"
            >
              upload .md/.txt
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.md,.json"
              onChange={(e) => void handleUpload(e)}
              className="hidden"
            />
          </div>

          <div className="max-h-[260px] divide-y divide-[#efede8] overflow-y-auto border border-[#e2e0da]">
            {documents.map((doc) => {
              const docChunks = chunks.filter((c) => c.docId === doc.id).length;
              const active = selectedDocFilter === doc.id;
              return (
                <div
                  key={doc.id}
                  onClick={() => setSelectedDocFilter(active ? "all" : doc.id)}
                  className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 transition ${
                    active ? "bg-[#f0f9f7]" : "bg-white hover:bg-[#fafaf8]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium text-[#171717]">
                      {doc.title}
                    </div>
                    <div className="font-mono text-[10px] text-[#78776f] tabular-nums">
                      {doc.id} · {docChunks} chunks · {doc.content.split(/\s+/).length}w
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (documents.length > 1) onDeleteDocument(doc.id);
                    }}
                    disabled={documents.length <= 1}
                    className="font-mono text-[10.5px] text-[#78776f] hover:text-[#9f1239] disabled:opacity-25"
                  >
                    remove
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <form onSubmit={handleAdd} className="border border-[#e2e0da] bg-white p-4 space-y-2.5">
          <h2 className="border-b border-[#efede8] pb-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#52524e]">
            Ingest Document
          </h2>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_120px]">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title"
              className="border border-[#d8d5ce] bg-[#fdfcfb] px-2.5 py-1.5 text-[12.5px] text-[#171717] focus:border-[#171717] focus:outline-none"
            />
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Tag"
              className="border border-[#d8d5ce] bg-[#fdfcfb] px-2.5 py-1.5 font-mono text-[11.5px] text-[#171717] focus:border-[#171717] focus:outline-none"
            />
          </div>

          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={5}
            placeholder="# Section Heading&#10;Paste Markdown or plain text to chunk and index..."
            className="w-full border border-[#d8d5ce] bg-[#fdfcfb] px-3 py-2 font-mono text-[11.5px] leading-relaxed text-[#171717] focus:border-[#171717] focus:outline-none"
          />

          <button
            type="submit"
            disabled={!title.trim() || content.trim().length < 20}
            className="w-full border border-[#171717] bg-[#171717] px-3 py-2 text-[12.5px] font-medium text-white transition hover:bg-[#333333] disabled:opacity-40"
          >
            Add &amp; Re-Index
          </button>
        </form>
      </div>

      <section className="min-w-0 border border-[#e2e0da] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#efede8] pb-2">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#52524e]">
            Chunk Output ({visibleChunks.length})
          </h2>
          {selectedDocFilter !== "all" && (
            <button
              type="button"
              onClick={() => setSelectedDocFilter("all")}
              className="font-mono text-[10.5px] text-[#1e4e8c] underline underline-offset-4"
            >
              clear filter
            </button>
          )}
        </div>

        <div className="grid gap-3 border border-[#efede8] bg-[#f9f8f6] p-3 sm:grid-cols-3 font-mono text-[11px]">
          <label className="space-y-1">
            <span className="block text-[10px] uppercase text-[#78776f]">strategy</span>
            <select
              value={chunkConfig.strategy}
              onChange={(e) =>
                onChunkConfigChange({
                  ...chunkConfig,
                  strategy: e.target.value as ChunkStrategy,
                })
              }
              className="w-full border border-[#d8d5ce] bg-white px-2 py-1 text-[11.5px] text-[#171717] focus:outline-none"
            >
              <option value="recursive">recursive (md)</option>
              <option value="sentence">sentence</option>
              <option value="fixed">fixed window</option>
            </select>
          </label>

          <div className="space-y-1.5">
            <div className="flex justify-between tabular-nums">
              <span className="text-[10px] uppercase text-[#78776f]">size</span>
              <span className="text-[#171717]">{chunkConfig.chunkSize}w</span>
            </div>
            <input
              type="range"
              min={24}
              max={140}
              step={8}
              value={chunkConfig.chunkSize}
              onChange={(e) =>
                onChunkConfigChange({ ...chunkConfig, chunkSize: Number(e.target.value) })
              }
              className="w-full"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between tabular-nums">
              <span className="text-[10px] uppercase text-[#78776f]">overlap</span>
              <span className="text-[#171717]">{chunkConfig.overlap}w</span>
            </div>
            <input
              type="range"
              min={0}
              max={Math.min(40, Math.floor(chunkConfig.chunkSize / 2))}
              step={4}
              value={Math.min(chunkConfig.overlap, Math.floor(chunkConfig.chunkSize / 2))}
              onChange={(e) =>
                onChunkConfigChange({ ...chunkConfig, overlap: Number(e.target.value) })
              }
              className="w-full"
            />
          </div>
        </div>

        <div className="max-h-[540px] divide-y divide-[#efede8] overflow-y-auto border border-[#e2e0da]">
          {visibleChunks.map((chunk) => {
            const overlapPrefix =
              chunk.overlapPrefixChars > 0 ? chunk.text.slice(0, chunk.overlapPrefixChars) : "";
            const body =
              chunk.overlapPrefixChars > 0 ? chunk.text.slice(chunk.overlapPrefixChars) : chunk.text;
            return (
              <div key={chunk.id} className="bg-[#fdfcfb] p-3 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] tabular-nums">
                  <span className="font-medium text-[#0f766e]">
                    {chunk.docTitle} / {chunk.section}
                  </span>
                  <span className="text-[#78776f]">
                    #{chunk.chunkIndex} · {chunk.tokenCount}w
                    {chunk.overlapPrefixChars > 0 ? " · overlap" : ""}
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[#3a3a37]">
                  {overlapPrefix && (
                    <span className="bg-[#ece8fb] text-[#3d2e80]">{overlapPrefix}</span>
                  )}
                  {body}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
