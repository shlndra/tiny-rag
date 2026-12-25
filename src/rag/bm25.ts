import { tokenizeWithSpans } from "./tokenizer";
import type { BM25Hit, BM25TermBreakdown, Chunk } from "./types";

/**
 * Pure TypeScript Okapi BM25 inverted index with non-negative Lucene/Robertson IDF:
 *   IDF(t)   = ln( (N - df + 0.5) / (df + 0.5) + 1 )
 *   score    = Σ IDF(t) * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl / avgdl))
 */
export class BM25Index {
  readonly docCount: number;
  readonly avgDocLen: number;
  private readonly docLengths: Float32Array;
  private readonly postings: Map<string, Array<{ docIdx: number; tf: number }>>;
  private readonly dfMap: Map<string, number>;

  constructor(chunks: Chunk[]) {
    this.docCount = chunks.length;
    this.docLengths = new Float32Array(chunks.length);
    this.postings = new Map();
    this.dfMap = new Map();

    let totalLen = 0;
    for (let i = 0; i < chunks.length; i++) {
      // Include section heading & doc title gently so titled sections match lexical queries
      const indexedText = `${chunks[i].docTitle} ${chunks[i].section} ${chunks[i].text}`;
      const tokens = tokenizeWithSpans(indexedText, { removeStopwords: true, stem: true });
      this.docLengths[i] = tokens.length;
      totalLen += tokens.length;

      const freqs = new Map<string, number>();
      for (const tok of tokens) {
        freqs.set(tok.stem, (freqs.get(tok.stem) ?? 0) + 1);
      }

      for (const [term, tf] of freqs.entries()) {
        let list = this.postings.get(term);
        if (!list) {
          list = [];
          this.postings.set(term, list);
        }
        list.push({ docIdx: i, tf });
        this.dfMap.set(term, (this.dfMap.get(term) ?? 0) + 1);
      }
    }

    this.avgDocLen = chunks.length > 0 ? totalLen / chunks.length : 1;
  }

  get vocabSize(): number {
    return this.dfMap.size;
  }

  idf(term: string): number {
    const df = this.dfMap.get(term) ?? 0;
    if (df === 0) return 0;
    return Math.log((this.docCount - df + 0.5) / (df + 0.5) + 1);
  }

  search(query: string, topK: number, k1 = 1.5, b = 0.75): BM25Hit[] {
    if (this.docCount === 0) return [];
    const qTokens = tokenizeWithSpans(query, { removeStopwords: true, stem: true });
    // Deduplicate query terms while preserving first raw surface form
    const uniqueQueryTerms = new Map<string, string>();
    for (const t of qTokens) {
      if (!uniqueQueryTerms.has(t.stem)) uniqueQueryTerms.set(t.stem, t.normalized);
    }

    const scoreMap = new Map<number, { score: number; terms: BM25TermBreakdown[] }>();

    for (const [term, rawTerm] of uniqueQueryTerms.entries()) {
      const list = this.postings.get(term);
      if (!list) continue;
      const df = this.dfMap.get(term) ?? 0;
      const termIdf = this.idf(term);

      for (const { docIdx, tf } of list) {
        const dl = this.docLengths[docIdx];
        const norm = 1 - b + b * (dl / Math.max(1, this.avgDocLen));
        const contrib = termIdf * ((tf * (k1 + 1)) / (tf + k1 * norm));

        let entry = scoreMap.get(docIdx);
        if (!entry) {
          entry = { score: 0, terms: [] };
          scoreMap.set(docIdx, entry);
        }
        entry.score += contrib;
        entry.terms.push({
          term,
          rawTerm,
          tf,
          df,
          idf: termIdf,
          score: contrib,
        });
      }
    }

    const hits: BM25Hit[] = Array.from(scoreMap.entries())
      .map(([chunkIndex, info]) => ({
        chunkIndex,
        score: info.score,
        rank: 0,
        terms: info.terms.sort((a, b) => b.score - a.score),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.min(topK, scoreMap.size));

    hits.forEach((h, i) => {
      h.rank = i + 1;
    });
    return hits;
  }
}
