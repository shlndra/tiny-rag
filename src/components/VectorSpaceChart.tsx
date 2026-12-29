"use client";

import React, { useMemo, useState } from "react";
import type { VectorPoint2D } from "@/rag/types";

interface VectorSpaceChartProps {
  points: VectorPoint2D[];
  queryPoint: { x: number; y: number };
  queryText: string;
}

/** Muted scientific categorical palette (ColorBrewer-inspired) */
const DOC_PALETTE = [
  "#1e4e8c",
  "#0f766e",
  "#9a5b13",
  "#6d28d9",
  "#9f1239",
  "#3f6212",
  "#334155",
  "#0369a1",
];

export function VectorSpaceChart({ points, queryPoint, queryText }: VectorSpaceChartProps) {
  const [hovered, setHovered] = useState<VectorPoint2D | null>(null);

  const width = 760;
  const height = 368;
  const pad = { top: 24, right: 24, bottom: 40, left: 52 };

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
          color: docColorMap.get(p.docId) ?? "#1e4e8c",
        });
      }
    }
    return Array.from(seen.values());
  }, [points, docColorMap]);

  const { toX, toY, zeroX, zeroY } = useMemo(() => {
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
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;
    const mapX = (x: number) => pad.left + ((x - (minX - mX)) / (spanX + 2 * mX)) * plotW;
    const mapY = (y: number) => pad.top + plotH - ((y - (minY - mY)) / (spanY + 2 * mY)) * plotH;
    return { toX: mapX, toY: mapY, zeroX: mapX(0), zeroY: mapY(0) };
  }, [points, queryPoint]);

  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const qx = toX(queryPoint.x);
  const qy = toY(queryPoint.y);
  const retrievedPoints = points.filter((p) => p.isRetrieved);

  return (
    <div className="space-y-3">
      <div className="relative border border-[#e2e0da] bg-[#fdfcfb]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="block h-auto w-full"
          role="img"
          aria-label="2D PCA projection of chunk embeddings and active query vector"
        >
          <rect x={pad.left} y={pad.top} width={plotW} height={plotH} fill="#ffffff" stroke="#d8d5ce" strokeWidth="1" />

          {/* Origin axes */}
          {zeroX >= pad.left && zeroX <= pad.left + plotW && (
            <line
              x1={zeroX}
              x2={zeroX}
              y1={pad.top}
              y2={pad.top + plotH}
              stroke="#e5e3dc"
              strokeDasharray="3 3"
            />
          )}
          {zeroY >= pad.top && zeroY <= pad.top + plotH && (
            <line
              x1={pad.left}
              x2={pad.left + plotW}
              y1={zeroY}
              y2={zeroY}
              stroke="#e5e3dc"
              strokeDasharray="3 3"
            />
          )}

          {/* Axis labels */}
          <text
            x={pad.left + plotW / 2}
            y={height - 10}
            textAnchor="middle"
            fill="#52524e"
            fontSize="10.5"
            fontFamily="var(--font-sans)"
          >
            PC₁ (dominant LSA semantic axis)
          </text>
          <text
            x={16}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            fill="#52524e"
            fontSize="10.5"
            fontFamily="var(--font-sans)"
            transform={`rotate(-90 16 ${pad.top + plotH / 2})`}
          >
            PC₂
          </text>

          {/* Neighbor vectors */}
          {retrievedPoints.map((pt) => (
            <line
              key={`edge-${pt.chunkIndex}`}
              x1={qx}
              y1={qy}
              x2={toX(pt.x)}
              y2={toY(pt.y)}
              stroke="#78776f"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          ))}

          {/* Background chunks */}
          {points
            .filter((p) => !p.isRetrieved)
            .map((pt) => {
              const color = docColorMap.get(pt.docId) ?? "#1e4e8c";
              const isHover = hovered?.chunkIndex === pt.chunkIndex;
              return (
                <circle
                  key={`pt-${pt.chunkIndex}`}
                  cx={toX(pt.x)}
                  cy={toY(pt.y)}
                  r={isHover ? 6.5 : 4.2}
                  fill={color}
                  fillOpacity={isHover ? 0.95 : 0.45}
                  stroke="#ffffff"
                  strokeWidth="1"
                  className="cursor-pointer"
                  onMouseEnter={() => setHovered(pt)}
                  onMouseLeave={() => setHovered(null)}
                />
              );
            })}

          {/* Retrieved Top-K chunks */}
          {retrievedPoints.map((pt) => {
            const color = docColorMap.get(pt.docId) ?? "#1e4e8c";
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
                  r={isHover ? 12 : 10}
                  fill="#ffffff"
                  stroke={color}
                  strokeWidth="1.8"
                />
                <text
                  x={cx}
                  y={cy + 3.5}
                  textAnchor="middle"
                  fill={color}
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                >
                  {pt.citationNumber}
                </text>
              </g>
            );
          })}

          {/* Query crosshair */}
          <g transform={`translate(${qx}, ${qy})`}>
            <line x1="-8" y1="-8" x2="8" y2="8" stroke="#9f1239" strokeWidth="2.2" />
            <line x1="8" y1="-8" x2="-8" y2="8" stroke="#9f1239" strokeWidth="2.2" />
            <text
              y="-13"
              textAnchor="middle"
              fill="#9f1239"
              fontSize="9.5"
              fontWeight="600"
              fontFamily="var(--font-mono)"
            >
              query
            </text>
          </g>
        </svg>

        {hovered && (
          <div className="pointer-events-none absolute inset-x-2 bottom-2 sm:inset-auto sm:top-3 sm:right-3 sm:max-w-[280px] border border-[#cfcbc2] bg-white p-2.5">
            <div className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
              <span className="truncate font-semibold text-[#171717]">{hovered.docTitle}</span>
              <span className="shrink-0 text-[#1e4e8c] tabular-nums">
                cos={hovered.denseScore.toFixed(3)}
              </span>
            </div>
            <div className="mt-0.5 font-mono text-[10px] text-[#0f766e]">{hovered.section}</div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#52524e]">{hovered.snippet}</p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#52524e]">
        <span className="inline-flex items-center gap-1.5 font-mono text-[#9f1239]">
          × &ldquo;{queryText.slice(0, 32)}
          {queryText.length > 32 ? "…" : ""}&rdquo;
        </span>
        {docLegend.map((item) => (
          <span key={item.id} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
            {item.title}
          </span>
        ))}
      </div>
    </div>
  );
}
