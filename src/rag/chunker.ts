import { countWords, splitSentences } from "./tokenizer";
import type { Chunk, ChunkConfig, SourceDocument } from "./types";

interface WordSpan {
  word: string;
  start: number;
  end: number;
}

function getWordSpans(text: string): WordSpan[] {
  const spans: WordSpan[] = [];
  const regex = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    spans.push({ word: m[0], start: m.index, end: m.index + m[0].length });
  }
  return spans;
}

function chunkFixed(doc: SourceDocument, cfg: ChunkConfig): Chunk[] {
  const words = getWordSpans(doc.content);
  if (words.length === 0) return [];
  const size = Math.max(12, Math.round(cfg.chunkSize));
  const overlap = Math.max(0, Math.min(size - 4, Math.round(cfg.overlap)));
  const step = Math.max(1, size - overlap);
  const chunks: Chunk[] = [];

  for (let i = 0, idx = 0; i < words.length; i += step, idx++) {
    const endIdx = Math.min(words.length, i + size);
    const startChar = words[i].start;
    const endChar = words[endIdx - 1].end;
    const text = doc.content.slice(startChar, endChar).trim();
    if (!text) continue;

    let overlapPrefixChars = 0;
    if (idx > 0 && overlap > 0 && i < words.length) {
      const prevEndChar = words[Math.min(words.length - 1, i - step + size - 1)].end;
      if (prevEndChar > startChar) {
        overlapPrefixChars = Math.min(text.length, prevEndChar - startChar);
      }
    }

    chunks.push({
      id: `${doc.id}::c${idx}`,
      docId: doc.id,
      docTitle: doc.title,
      category: doc.category,
      section: "Full document",
      chunkIndex: idx,
      text,
      startChar,
      endChar,
      tokenCount: endIdx - i,
      overlapPrefixChars,
    });

    if (endIdx >= words.length) break;
  }
  return chunks;
}

function chunkSentenceAware(doc: SourceDocument, cfg: ChunkConfig): Chunk[] {
  const sents = splitSentences(doc.content).filter((s) => !s.text.startsWith("#"));
  if (sents.length === 0) return chunkFixed(doc, cfg);

  const targetWords = Math.max(16, Math.round(cfg.chunkSize));
  const overlapTarget = Math.max(0, Math.min(targetWords - 6, Math.round(cfg.overlap)));
  const chunks: Chunk[] = [];

  let i = 0;
  let chunkIdx = 0;
  while (i < sents.length) {
    const group: typeof sents = [];
    let wordsAcc = 0;
    const startI = i;

    while (i < sents.length) {
      const wc = countWords(sents[i].text);
      if (group.length > 0 && wordsAcc + wc > targetWords) break;
      group.push(sents[i]);
      wordsAcc += wc;
      i += 1;
    }

    const startChar = group[0].start;
    const endChar = group[group.length - 1].end;
    const text = doc.content.slice(startChar, endChar).trim();
    if (text) {
      let overlapPrefixChars = 0;
      if (chunkIdx > 0 && chunks.length > 0) {
        const prevEnd = chunks[chunks.length - 1].endChar;
        if (prevEnd > startChar) {
          overlapPrefixChars = Math.min(text.length, prevEnd - startChar);
        }
      }
      chunks.push({
        id: `${doc.id}::c${chunkIdx}`,
        docId: doc.id,
        docTitle: doc.title,
        category: doc.category,
        section: "Sentence group",
        chunkIndex: chunkIdx,
        text,
        startChar,
        endChar,
        tokenCount: wordsAcc,
        overlapPrefixChars,
      });
      chunkIdx += 1;
    }

    if (i >= sents.length) break;

    // Backtrack sentences to achieve approximate overlap target
    if (overlapTarget > 0) {
      let backWords = 0;
      let nextI = i;
      while (nextI > startI + 1 && backWords < overlapTarget) {
        const candidate = sents[nextI - 1];
        const wc = countWords(candidate.text);
        if (backWords > 0 && backWords + wc > overlapTarget * 1.4) break;
        backWords += wc;
        nextI -= 1;
      }
      i = nextI;
    }
  }

  return chunks;
}

/**
 * Recursive Markdown-aware chunker:
 * Splits by `#` / `##` headings first to preserve section metadata, then packs paragraphs,
 * then falls back to sentences and word windows if a paragraph exceeds chunkSize.
 */
function chunkRecursive(doc: SourceDocument, cfg: ChunkConfig): Chunk[] {
  const targetWords = Math.max(16, Math.round(cfg.chunkSize));
  const overlapWords = Math.max(0, Math.min(targetWords - 6, Math.round(cfg.overlap)));
  const content = doc.content;

  // Split into heading-tagged sections
  const sections: Array<{ title: string; start: number; text: string }> = [];
  const headingRegex = /^#{1,3}\s+(.+)$/gm;
  const matches: Array<{ title: string; index: number; end: number }> = [];
  let hm: RegExpExecArray | null;
  while ((hm = headingRegex.exec(content)) !== null) {
    matches.push({ title: hm[1].trim(), index: hm.index, end: hm.index + hm[0].length });
  }

  if (matches.length === 0) {
    sections.push({ title: doc.title, start: 0, text: content });
  } else {
    if (matches[0].index > 0) {
      const lead = content.slice(0, matches[0].index).trim();
      if (lead) sections.push({ title: doc.title, start: 0, text: lead });
    }
    for (let s = 0; s < matches.length; s++) {
      const bodyStart = matches[s].end;
      const bodyEnd = s + 1 < matches.length ? matches[s + 1].index : content.length;
      const body = content.slice(bodyStart, bodyEnd);
      if (body.trim()) {
        sections.push({ title: matches[s].title, start: bodyStart, text: body });
      }
    }
  }

  const chunks: Chunk[] = [];
  let globalIdx = 0;

  for (const section of sections) {
    // Split section into paragraphs while tracking offsets
    const paras: Array<{ text: string; start: number; end: number }> = [];
    const pRegex = /\S[\s\S]*?(?=\n\s*\n|$)/g;
    let pm: RegExpExecArray | null;
    while ((pm = pRegex.exec(section.text)) !== null) {
      const raw = pm[0].trim();
      if (!raw) continue;
      const off = section.start + pm.index + pm[0].indexOf(raw);
      paras.push({ text: raw, start: off, end: off + raw.length });
    }

    // Break oversized paragraphs into sentences
    const units: Array<{ text: string; start: number; end: number; wc: number }> = [];
    for (const para of paras) {
      const wc = countWords(para.text);
      if (wc <= targetWords) {
        units.push({ ...para, wc });
      } else {
        const sents = splitSentences(para.text);
        for (const s of sents) {
          const sWc = countWords(s.text);
          if (sWc <= targetWords) {
            units.push({ text: s.text, start: para.start + s.start, end: para.start + s.end, wc: sWc });
          } else {
            // Hard fallback to word window
            const ws = getWordSpans(s.text);
            for (let k = 0; k < ws.length; k += Math.max(1, targetWords - overlapWords)) {
              const e = Math.min(ws.length, k + targetWords);
              const subStart = para.start + s.start + ws[k].start;
              const subEnd = para.start + s.start + ws[e - 1].end;
              const subText = content.slice(subStart, subEnd).trim();
              if (subText) units.push({ text: subText, start: subStart, end: subEnd, wc: e - k });
              if (e >= ws.length) break;
            }
          }
        }
      }
    }

    let u = 0;
    while (u < units.length) {
      const startU = u;
      let accWc = 0;
      const group: typeof units = [];
      while (u < units.length) {
        if (group.length > 0 && accWc + units[u].wc > targetWords) break;
        group.push(units[u]);
        accWc += units[u].wc;
        u += 1;
      }

      const startChar = group[0].start;
      const endChar = group[group.length - 1].end;
      const text = group.map((g) => g.text).join("\n\n").trim();

      let overlapPrefixChars = 0;
      if (u > startU && chunks.length > 0 && chunks[chunks.length - 1].docId === doc.id && chunks[chunks.length - 1].section === section.title) {
        const prevEnd = chunks[chunks.length - 1].endChar;
        if (prevEnd > startChar) {
          overlapPrefixChars = Math.min(text.length, prevEnd - startChar);
        }
      }

      if (text) {
        chunks.push({
          id: `${doc.id}::c${globalIdx}`,
          docId: doc.id,
          docTitle: doc.title,
          category: doc.category,
          section: section.title,
          chunkIndex: globalIdx,
          text,
          startChar,
          endChar,
          tokenCount: accWc,
          overlapPrefixChars,
        });
        globalIdx += 1;
      }

      if (u >= units.length) break;

      if (overlapWords > 0) {
        let back = 0;
        let nextU = u;
        while (nextU > startU + 1 && back < overlapWords) {
          const cand = units[nextU - 1];
          if (back > 0 && back + cand.wc > overlapWords * 1.4) break;
          back += cand.wc;
          nextU -= 1;
        }
        u = nextU;
      }
    }
  }

  return chunks;
}

export function chunkDocuments(docs: SourceDocument[], cfg: ChunkConfig): Chunk[] {
  const out: Chunk[] = [];
  for (const doc of docs) {
    if (!doc.content.trim()) continue;
    const chunks =
      cfg.strategy === "fixed"
        ? chunkFixed(doc, cfg)
        : cfg.strategy === "sentence"
        ? chunkSentenceAware(doc, cfg)
        : chunkRecursive(doc, cfg);
    out.push(...chunks);
  }
  return out;
}
