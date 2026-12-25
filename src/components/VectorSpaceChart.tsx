"use client";

import React, { useMemo, useState } from "react";
import type { VectorPoint2D } from "@/rag/types";

interface VectorSpaceChartProps {
  points: VectorPoint2D[];
  queryPoint: { x: number; y: number };
  queryText: string;
}

const DOC_PALETTE = [
  "#38bdf8",
  "#a78bfa",
  "#3fd1a0",
  "#f472b6",
  "#facc15",
  "#60a5fa",
  "#fb923c",
  "#2dd4bf",
];

export function VectorSpaceChart({ points, queryPoint, queryText }: VectorSpaceChartProps) {
  const [hovered, setHovered] = useState<VectorPoint2D | null>(null);

  const width = 760;
  const height = 370;
  const pad = 40;

  const docColorMap = useMemo(() => {
    const map = new Map<string, string>();
    const uniqueIds = Array.from(new Set(points.map((p) => p.docId)));
    uniqueIds.forEach((id, i) => map.set(id, DOC_PALETTE[i % DOC_PALETTE.length]));
    return map;
  }, [points]);

  const docLegend = useMemo(() => {
    const seen = new Map<string, { id: string; title: string; color: string }>();
    for (const p of points) {
      if (!seen.has(p.docId)) {
        seen.set(p.docId, {
          id: p.docId,
          title: p.docTitle,
          color: docColorMap.get(p.docId) ?? "#38bdf8",
        });
      }
    }
    return Array.from(seen.values());
  }, [points, docColorMap]);

  const { toX, toY } = useMemo(() => {
    const xs = [...points.map((p) => p.x), queryPoint.x];
    const ys = [...points.map((p) => p.y), queryPoint.y];
    const minX = xs.length > 0 ? Math.min(...xs) : -1;
    const maxX = xs.length > 0 ? Math.max(...xs) : 1;
    const minY = ys.length > 0 ? Math.min(...ys) : -1;
    const maxY = ys.length > 0 ? Math.max(...ys) : 1;
    const spanX = Math.max(0.2, maxX - minX);
    const spanY = Math.max(0.2, maxY - minY);
    const mX = spanX * 0.14;
    const mY = spanY * 0.14;
    return {
      toX: (x: number) => pad + ((x - (minX - mX)) / (spanX + 2 * mX)) * (width - 2 * pad),
      toY: (y: number) => height - pad - ((y - (minY - mY)) / (spanY + 2 * mY)) * (height - 2 * pad),
    };
  }, [points, queryPoint]);

  const qx = toX(queryPoint.x);
  const qy = toY(queryPoint.y);
  const retrievedPoints = points.filter((p) => p.isRetrieved);

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#090b10]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block"
          role="img"
          aria-label="2D PCA projection of chunk embeddings and active query vector"
        >
          {/* Subtle grid */}
          {[0.25, 0.5, 0.75].map((f) => (
            <g key={f}>
              <line
                x1={pad + f * (width - 2 * pad)}
                x2={pad + f * (width - 2 * pad)}
                y1={pad}
                y2={height - pad}
                stroke="rgba(255,255,255,0.045)"
                strokeDasharray="3 4"
              />
              <line
                x1={pad}
                x2={width - pad}
                y1={pad + f * (height - 2 * pad)}
                y2={pad + f * (height - 2 * pad)}
                stroke="rgba(255,255,255,0.045)"
                strokeDasharray="3 4"
              />
            </g>
          ))}

          {/* Axis labels */}
          <text
            x={width / 2}
            y={height - 12}
            textAnchor="middle"
            fill="#666e82"
            fontSize="10.5"
            fontFamily="var(--font-mono)"
          >
            PCA Component 1 (LSA semantic axis)
          </text>
          <text
            x={14}
            y={height / 2}
            textAnchor="middle"
            fill="#666e82"
            fontSize="10.5"
            fontFamily="var(--font-mono)"
            transform={`rotate(-90 14 ${height / 2})`}
          >
            PCA Component 2
          </text>

          {/* Nearest-neighbor connector lines from query vector to Top-K chunks */}
          {retrievedPoints.map((pt) => (
            <line
              key={`edge-${pt.chunkIndex}`}
              x1={qx}
              y1={qy}
              x2={toX(pt.x)}
              y2={toY(pt.y)}
              stroke="rgba(56,189,248,0.45)"
              strokeWidth="1.4"
              strokeDasharray="4 4"
            />
          ))}

          {/* Non-retrieved chunk points */}
          {points
            .filter((p) => !p.isRetrieved)
            .map((pt) => {
              const color = docColorMap.get(pt.docId) ?? "#38bdf8";
              const isHover = hovered?.chunkIndex === pt.chunkIndex;
              return (
                <circle
                  key={`pt-${pt.chunkIndex}`}
                  cx={toX(pt.x)}
                  cy={toY(pt.y)}
                  r={isHover ? 8 : 5.2}
                  fill={color}
                  fillOpacity={isHover ? 0.95 : 0.42}
                  stroke={isHover ? "#f2efe9" : "rgba(9,11,16,0.9)"}
                  strokeWidth={isHover ? 1.8 : 1}
                  className="cursor-pointer transition-all"
                  onMouseEnter={() => setHovered(pt)}
                  onMouseLeave={() => setHovered(null)}
                />
              );
            })}

          {/* Retrieved Top-K chunk points with citation badge */}
          {retrievedPoints.map((pt) => {
            const color = docColorMap.get(pt.docId) ?? "#38bdf8";
            const cx = toX(pt.x);
            const cy = toY(pt.y);
            const isHover = hovered?.chunkIndex === pt.chunkIndex;
            return (
              <g
                key={`ret-${pt.chunkIndex}`}
                className="cursor-pointer"
                onMouseEnter={() => setHovered(pt)}
                onMouseLeave={() => setHovered(null)}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHover ? 16 : 13}
                  fill={color}
                  fillOpacity={0.2}
                  stroke="#3fd1a0"
                  strokeWidth="1.8"
                />
                <circle cx={cx} cy={cy} r={8.5} fill={color} stroke="#090b10" strokeWidth="1.4" />
                <text
                  x={cx}
                  y={cy + 3.5}
                  textAnchor="middle"
                  fill="#090b10"
                  fontSize="9.5"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {pt.citationNumber}
                </text>
              </g>
            );
          })}

          {/* Active Query Vector Marker (Amber Diamond) */}
          <g transform={`translate(${qx}, ${qy})`}>
            <circle r="15" fill="rgba(240,154,78,0.16)" stroke="rgba(240,154,78,0.6)" strokeWidth="1.2" />
            <polygon
              points="0,-9 9,0 0,9 -9,0"
              fill="#f09a4e"
              stroke="#090b10"
              strokeWidth="1.8"
            />
            <text
              y="-18"
              textAnchor="middle"
              fill="#ffd5a6"
              fontSize="10"
              fontWeight="600"
              fontFamily="var(--font-mono)"
            >
              QUERY
            </text>
          </g>
        </svg>

        {hovered && (
          <div className="pointer-events-none absolute top-3 right-3 max-w-[290px] rounded-xl border border-white/15 bg-[#0d1018]/95 p-3 shadow-2xl backdrop-blur-sm">
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
              <span className="truncate font-semibold text-[#f2efe9]">{hovered.docTitle}</span>
              <span className="shrink-0 text-[#38bdf8]">cos {hovered.denseScore.toFixed(2)}</span>
            </div>
            <div className="mt-0.5 text-[10.5px] text-[#3fd1a0]">{hovered.section}</div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#b4bbc9]">{hovered.snippet}</p>
          </div>
        )}
      </div>

      {/* Document color legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#939bae]">
        <span className="inline-flex items-center gap-1.5 text-[#ffd5a6] font-mono">
          <span className="inline-block h-2.5 w-2.5 rotate-45 bg-[#f09a4e]" />
          Query: &ldquo;{queryText.slice(0, 28)}
          {queryText.length > 28 ? "…" : ""}&rdquo;
        </span>
        {docLegend.map((item) => (
          <span key={item.id} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: item.color }}
            />
            {item.title}
          </span>
        ))}
      </div>
    </div>
  );
}
