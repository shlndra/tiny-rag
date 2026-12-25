"use client";

import React, { useRef, useState } from "react";
import { FilePlus2, Scissors, Trash2, Upload } from "lucide-react";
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
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
      {/* Left: Documents list + Add/Upload form */}
      <div className="space-y-5">
        <div className="rounded-2xl border border-white/[0.08] bg-[#10131b] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xs font-medium uppercase tracking-wider text-[#939bae]">
                Indexed Documents ({documents.length})
              </h2>
              <p className="mt-0.5 font-mono text-[11px] text-[#666e82]">
                {chunks.length} total chunks · re-indexed in {indexTimeMs.toFixed(1)}ms
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#151924] px-3 py-1.5 text-xs font-medium text-[#d9dce5] transition hover:border-[#38bdf8]/50 hover:text-[#f2efe9]"
            >
              <Upload className="h-3.5 w-3.5 text-[#38bdf8]" />
              Upload .md/.txt
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.md,.json"
              onChange={(e) => void handleUpload(e)}
              className="hidden"
            />
          </div>

          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {documents.map((doc) => {
              const docChunks = chunks.filter((c) => c.docId === doc.id).length;
              const active = selectedDocFilter === doc.id;
              return (
                <div
                  key={doc.id}
                  onClick={() => setSelectedDocFilter(active ? "all" : doc.id)}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition ${
                    active
                      ? "border-[#38bdf8]/50 bg-[#38bdf8]/[0.08]"
                      : "border-white/[0.06] bg-[#090b10] hover:border-white/[0.14]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-[#f2efe9]">{doc.title}</div>
                    <div className="font-mono text-[10.5px] text-[#7b8396]">
                      {doc.category} · {docChunks} chunks · {doc.content.split(/\s+/).length} words
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (documents.length > 1) onDeleteDocument(doc.id);
                    }}
                    disabled={documents.length <= 1}
                    title="Remove document"
                    className="rounded-md p-1.5 text-[#666e82] transition hover:bg-[#f26c7d]/15 hover:text-[#f26c7d] disabled:opacity-25"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Add Custom Document Form */}
        <form
          onSubmit={handleAdd}
          className="rounded-2xl border border-white/[0.08] bg-[#10131b] p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <FilePlus2 className="h-4 w-4 text-[#3fd1a0]" />
            <h2 className="text-xs font-medium uppercase tracking-wider text-[#939bae]">
              Ingest Custom Document
            </h2>
          </div>

          <div className="grid grid-cols-[1fr_120px] gap-2.5">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Document title"
              className="rounded-xl border border-white/[0.09] bg-[#090b10] px-3 py-2 text-xs text-[#f2efe9] placeholder:text-[#5b6275] focus:border-[#3fd1a0]/55 focus:outline-none"
            />
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="rounded-xl border border-white/[0.09] bg-[#090b10] px-3 py-2 text-xs text-[#f2efe9] placeholder:text-[#5b6275] focus:border-[#3fd1a0]/55 focus:outline-none"
            />
          </div>

          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={5}
            placeholder="# Section Heading&#10;Paste Markdown or plain text notes here to chunk, embed, and query immediately…"
            className="w-full rounded-xl border border-white/[0.09] bg-[#090b10] px-3.5 py-2.5 font-mono text-xs leading-relaxed text-[#d9dce5] placeholder:text-[#5b6275] focus:border-[#3fd1a0]/55 focus:outline-none"
          />

          <button
            type="submit"
            disabled={!title.trim() || content.trim().length < 20}
            className="w-full rounded-xl bg-[#3fd1a0] px-4 py-2.5 text-sm font-semibold text-[#090b10] transition hover:bg-[#5ce0b4] disabled:opacity-40"
          >
            Add &amp; Re-Index Corpus
          </button>
        </form>
      </div>

      {/* Right: Chunking Controls + Visual Chunk Inspector */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#10131b] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scissors className="h-4 w-4 text-[#f09a4e]" />
            <h2 className="text-xs font-medium uppercase tracking-wider text-[#939bae]">
              Chunking Inspector ({visibleChunks.length})
            </h2>
          </div>
          {selectedDocFilter !== "all" && (
            <button
              type="button"
              onClick={() => setSelectedDocFilter("all")}
              className="text-[11px] text-[#38bdf8] hover:underline"
            >
              Show all docs
            </button>
          )}
        </div>

        <div className="grid gap-4 rounded-xl border border-white/[0.06] bg-[#090b10] p-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <span className="text-[11px] text-[#7b8396]">Strategy</span>
            <select
              value={chunkConfig.strategy}
              onChange={(e) =>
                onChunkConfigChange({
                  ...chunkConfig,
                  strategy: e.target.value as ChunkStrategy,
                })
              }
              className="w-full rounded-lg border border-white/[0.1] bg-[#151924] px-2.5 py-1.5 font-mono text-xs text-[#f2efe9] focus:outline-none"
            >
              <option value="recursive">Recursive (MD)</option>
              <option value="sentence">Sentence-aware</option>
              <option value="fixed">Fixed window</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px]">
              <span className="text-[#7b8396]">Chunk Size</span>
              <span className="font-mono text-[#f2efe9]">{chunkConfig.chunkSize}w</span>
            </div>
            <input
              type="range"
              min={24}
              max={140}
              step={8}
              value={chunkConfig.chunkSize}
              onChange={(e) =>
                onChunkConfigChange({
                  ...chunkConfig,
                  chunkSize: Number(e.target.value),
                })
              }
              className="w-full"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px]">
              <span className="text-[#7b8396]">Overlap</span>
              <span className="font-mono text-[#f2efe9]">{chunkConfig.overlap}w</span>
            </div>
            <input
              type="range"
              min={0}
              max={Math.min(40, Math.floor(chunkConfig.chunkSize / 2))}
              step={4}
              value={Math.min(chunkConfig.overlap, Math.floor(chunkConfig.chunkSize / 2))}
              onChange={(e) =>
                onChunkConfigChange({
                  ...chunkConfig,
                  overlap: Number(e.target.value),
                })
              }
              className="w-full"
            />
          </div>
        </div>

        <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
          {visibleChunks.map((chunk) => {
            const overlapPrefix =
              chunk.overlapPrefixChars > 0
                ? chunk.text.slice(0, chunk.overlapPrefixChars)
                : "";
            const body =
              chunk.overlapPrefixChars > 0
                ? chunk.text.slice(chunk.overlapPrefixChars)
                : chunk.text;
            return (
              <div
                key={chunk.id}
                className="rounded-xl border border-white/[0.06] bg-[#090b10] p-3.5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px]">
                  <span className="text-[#38bdf8] font-medium">
                    {chunk.docTitle} · {chunk.section}
                  </span>
                  <span className="text-[#666e82]">
                    #{chunk.chunkIndex} · {chunk.tokenCount}w
                    {chunk.overlapPrefixChars > 0 ? " · overlap" : ""}
                  </span>
                </div>
                <p className="font-mono text-[11.5px] leading-relaxed text-[#c7cdd9] whitespace-pre-wrap break-words">
                  {overlapPrefix && (
                    <span
                      title="Overlapping context carried from previous chunk"
                      className="rounded-[2px] bg-[#a78bfa]/20 text-[#ddd6fe]"
                    >
                      {overlapPrefix}
                    </span>
                  )}
                  {body}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
