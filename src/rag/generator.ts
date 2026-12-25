import { cosineSimilarityVec, type DenseEmbedder } from "./embeddings";
import { splitSentences, tokenizeTerms } from "./tokenizer";
import type {
  AnswerSentence,
  CitationSpan,
  GeneratedAnswer,
  RetrievalConfig,
  RetrievedChunk,
} from "./types";

/**
 * Zero-API-key Grounded Answer Synthesizer & Citation Verifier.
 * Scores sentences strictly inside the retrieved Top-K context, suppresses redundant
 * claims, enforces an abstention guardrail on off-topic queries, attaches verifiable
 * inline `[1] [2]` citations, and formats the exact prompt window an LLM would receive.
 */
export function synthesizeGroundedAnswer(
  query: string,
  retrieved: RetrievedChunk[],
  embedder: DenseEmbedder,
  queryVec: Float32Array,
  config: RetrievalConfig
): GeneratedAnswer {
  const maxDenseSim = retrieved.length > 0 ? Math.max(...retrieved.map((r) => r.denseScore)) : 0;
  const maxBM25Score = retrieved.length > 0 ? Math.max(...retrieved.map((r) => r.bm25Score)) : 0;
  const qTerms = Array.from(new Set(tokenizeTerms(query, { removeStopwords: true, stem: true })));
  const contextTokensUsed = retrieved.reduce((sum, r) => sum + r.chunk.tokenCount, 0);

  const promptPreview = buildPromptPreview(query, retrieved);

  // Guardrail 1: empty index / no hits
  if (retrieved.length === 0) {
    return {
      abstained: true,
      abstainReason: "No matching chunks were retrieved from the active knowledge base.",
      text: "I don't have grounded context in the indexed documents to answer that question.",
      sentences: [],
      citations: [],
      groundednessScore: 0,
      maxDenseSim: 0,
      maxBM25Score: 0,
      uniqueDocsCited: 0,
      contextTokensUsed: 0,
      promptPreview,
    };
  }

  // Guardrail 2: abstention when query falls below semantic/lexical/OOV grounding thresholds
  const coverage = embedder.measureQueryCoverage(query);
  const lexicalSupport =
    qTerms.length > 0
      ? Math.max(
          ...retrieved.map((r) => {
            const cTerms = new Set(tokenizeTerms(`${r.chunk.docTitle} ${r.chunk.section} ${r.chunk.text}`));
            const hits = qTerms.filter((t) => cTerms.has(t)).length;
            return hits / qTerms.length;
          })
        )
      : 0;

  // Out-of-domain guard: if zero exact stemmed query words exist in the corpus vocabulary
  // AND dense confidence is not overwhelming, abstain instead of hallucinating on stray n-grams.
  const oovUnanchored = coverage.totalWords >= 2 && coverage.matchedWords === 0 && maxBM25Score < 0.2;
  const belowDenseThreshold = config.mode !== "bm25" && maxDenseSim < config.abstentionThreshold;
  const belowBm25Threshold = config.mode === "bm25" && maxBM25Score < 0.8;
  const weakHybrid =
    (config.mode === "hybrid_rrf" || config.mode === "hybrid_linear") &&
    maxDenseSim < config.abstentionThreshold &&
    lexicalSupport < 0.34;

  if (oovUnanchored || belowBm25Threshold || (config.mode === "dense" && belowDenseThreshold) || weakHybrid) {
    const reason = oovUnanchored
      ? `Out-of-domain query (0/${coverage.totalWords} query terms found in indexed corpus vocabulary, BM25 ${maxBM25Score.toFixed(2)}).`
      : `Insufficient grounded context (max dense sim ${maxDenseSim.toFixed(2)} < threshold ${config.abstentionThreshold.toFixed(2)}, lexical coverage ${(lexicalSupport * 100).toFixed(0)}%).`;
    return {
      abstained: true,
      abstainReason: reason,
      text: "Insufficient grounded context in the indexed documents to answer reliably. Add relevant documents or adjust the abstention threshold.",
      sentences: [],
      citations: [],
      groundednessScore: 0,
      maxDenseSim,
      maxBM25Score,
      uniqueDocsCited: 0,
      contextTokensUsed,
      promptPreview,
    };
  }

  // Collect candidate sentences across retrieved chunks
  interface SentCandidate {
    text: string;
    citationNumber: number;
    chunkId: string;
    docTitle: string;
    section: string;
    score: number;
    supportScore: number;
    vec: Float32Array;
    terms: Set<string>;
  }

  const candidates: SentCandidate[] = [];
  for (const r of retrieved) {
    const rawSents = splitSentences(r.chunk.text);
    for (let sIdx = 0; sIdx < rawSents.length; sIdx++) {
      const sText = rawSents[sIdx].text.replace(/^#+\s*/, "").trim();
      if (sText.length < 24 || sText.split(/\s+/).length < 5) continue;

      const sTerms = new Set(tokenizeTerms(sText, { removeStopwords: true, stem: true }));
      const overlapCount = qTerms.filter((t) => sTerms.has(t)).length;
      const coverage = qTerms.length > 0 ? overlapCount / qTerms.length : 0;

      const sVec = embedder.embedQuery(sText);
      const denseSim = sVec.length > 0 && queryVec.length > 0 ? Math.max(0, cosineSimilarityVec(queryVec, sVec)) : 0;
      const rankBoost = 1 / (1 + 0.28 * (r.finalRank - 1));
      const leadBoost = sIdx === 0 ? 0.06 : 0;

      const score = 0.45 * coverage + 0.38 * denseSim + 0.17 * rankBoost + leadBoost;
      const supportScore = Math.min(1, 0.55 * denseSim + 0.45 * Math.max(coverage, Math.min(1, r.denseScore)));

      candidates.push({
        text: sText.endsWith(".") || sText.endsWith("!") || sText.endsWith("?") ? sText : `${sText}.`,
        citationNumber: r.citationNumber,
        chunkId: r.chunk.id,
        docTitle: r.chunk.docTitle,
        section: r.chunk.section,
        score,
        supportScore,
        vec: sVec,
        terms: sTerms,
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  // Select up to 3 diverse, high-support sentences
  const selected: SentCandidate[] = [];
  for (const cand of candidates) {
    if (selected.length >= 3) break;
    let duplicate = false;
    for (const prev of selected) {
      if (cand.text === prev.text) {
        duplicate = true;
        break;
      }
      if (cand.vec.length > 0 && prev.vec.length > 0 && cosineSimilarityVec(cand.vec, prev.vec) > 0.78) {
        duplicate = true;
        break;
      }
    }
    if (!duplicate) selected.push(cand);
  }

  // Fallback if all chunks had very short sentences
  if (selected.length === 0) {
    const top = retrieved[0];
    const snippet = top.chunk.text.slice(0, 220).trim();
    selected.push({
      text: snippet.endsWith(".") ? snippet : `${snippet}...`,
      citationNumber: top.citationNumber,
      chunkId: top.chunk.id,
      docTitle: top.chunk.docTitle,
      section: top.chunk.section,
      score: Math.max(0.2, top.denseScore),
      supportScore: Math.max(0.2, top.denseScore),
      vec: new Float32Array(0),
      terms: new Set(tokenizeTerms(snippet)),
    });
  }

  const answerSentences: AnswerSentence[] = selected.map((s) => ({
    text: s.text,
    citations: [s.citationNumber],
    supportScore: s.supportScore,
  }));

  const text = answerSentences.map((s) => `${s.text} [${s.citations.join(",")}]`).join(" ");

  const citedNums = Array.from(new Set(selected.map((s) => s.citationNumber))).sort((a, b) => a - b);
  const citations: CitationSpan[] = citedNums.map((num) => {
    const hit = retrieved.find((r) => r.citationNumber === num)!;
    const quote = selected.find((s) => s.citationNumber === num)?.text ?? hit.chunk.text.slice(0, 160);
    return {
      citationNumber: num,
      chunkId: hit.chunk.id,
      docTitle: hit.chunk.docTitle,
      section: hit.chunk.section,
      quote,
      score: hit.denseScore,
    };
  });

  // Groundedness = fraction of answer content stems directly verified in cited chunks
  const citedTermSet = new Set<string>();
  for (const num of citedNums) {
    const hit = retrieved.find((r) => r.citationNumber === num);
    if (!hit) continue;
    for (const t of tokenizeTerms(`${hit.chunk.docTitle} ${hit.chunk.section} ${hit.chunk.text}`)) {
      citedTermSet.add(t);
    }
  }
  const ansTerms = tokenizeTerms(selected.map((s) => s.text).join(" "));
  const verifiedTerms = ansTerms.filter((t) => citedTermSet.has(t)).length;
  const groundednessScore = ansTerms.length > 0 ? verifiedTerms / ansTerms.length : 0;

  const uniqueDocsCited = new Set(citations.map((c) => c.docTitle)).size;

  return {
    abstained: false,
    abstainReason: null,
    text,
    sentences: answerSentences,
    citations,
    groundednessScore,
    maxDenseSim,
    maxBM25Score,
    uniqueDocsCited,
    contextTokensUsed,
    promptPreview,
  };
}

function buildPromptPreview(query: string, retrieved: RetrievedChunk[]): string {
  const contextBlocks = retrieved
    .map(
      (r) =>
        `[${r.citationNumber}] ${r.chunk.docTitle} › ${r.chunk.section}\n${r.chunk.text.trim()}`
    )
    .join("\n\n");

  return [
    "SYSTEM:",
    "Answer the user question strictly using the numbered context passages below.",
    "Cite every claim inline using [1], [2], etc. If the passages do not contain the answer, refuse and say you do not have enough grounded context.",
    "",
    "CONTEXT:",
    contextBlocks || "(none retrieved)",
    "",
    "USER QUESTION:",
    query.trim(),
  ].join("\n");
}
