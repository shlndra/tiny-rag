"use client";

import React from "react";
import { stemWord } from "@/rag/tokenizer";

interface HighlightTextProps {
  text: string;
  queryTerms: string[];
  className?: string;
}

/** Safe React token highlighter that highlights stemmed query matches without HTML injection. */
export function HighlightText({ text, queryTerms, className = "" }: HighlightTextProps) {
  if (!queryTerms.length) {
    return <span className={className}>{text}</span>;
  }

  const stemSet = new Set(queryTerms);
  const parts: React.ReactNode[] = [];
  const regex = /[A-Za-z0-9][A-Za-z0-9_'-]*/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  let key = 0;

  while ((m = regex.exec(text)) !== null) {
    if (m.index > lastIdx) {
      parts.push(text.slice(lastIdx, m.index));
    }
    const raw = m[0];
    const norm = raw.toLowerCase().replace(/^['-]+|['-]+$/g, "");
    if (norm && stemSet.has(stemWord(norm))) {
      parts.push(
        <mark
          key={key++}
          className="rounded-[3px] bg-[#f09a4e]/25 px-0.5 text-[#ffd5a6] font-medium"
        >
          {raw}
        </mark>
      );
    } else {
      parts.push(raw);
    }
    lastIdx = m.index + raw.length;
  }

  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }

  return <span className={className}>{parts}</span>;
}
