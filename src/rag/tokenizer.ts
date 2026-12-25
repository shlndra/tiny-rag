const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "for", "if", "in",
  "into", "is", "it", "no", "not", "of", "on", "or", "such", "that", "the",
  "their", "then", "there", "these", "they", "this", "to", "was", "will",
  "with", "what", "when", "where", "which", "who", "whom", "why", "how",
  "can", "could", "should", "would", "do", "does", "did", "done", "has",
  "have", "had", "from", "its", "also", "more", "most", "some", "than",
  "them", "very", "you", "your", "our", "we", "one", "two", "using", "used",
  "use", "make", "makes", "like", "just", "over", "each", "only", "both",
]);

export interface TokenSpan {
  raw: string;
  normalized: string;
  stem: string;
  start: number;
  end: number;
}

/**
 * Lightweight, deterministic Porter-inspired English stemmer so morphological
 * variants ("retrieving", "retrieval", "retrieved") share the same stem.
 */
export function stemWord(word: string): string {
  if (word.length <= 3) return word;
  let w = word;

  if (w.endsWith("ies") && w.length > 4) w = w.slice(0, -3) + "y";
  else if (w.endsWith("sses")) w = w.slice(0, -2);
  else if (w.endsWith("s") && !w.endsWith("ss") && w.length > 4) w = w.slice(0, -1);

  if (w.endsWith("ization") && w.length > 8) w = w.slice(0, -7) + "iz";
  else if (w.endsWith("ational") && w.length > 8) w = w.slice(0, -7) + "at";
  else if (w.endsWith("fulness") && w.length > 8) w = w.slice(0, -4);
  else if (w.endsWith("iveness") && w.length > 8) w = w.slice(0, -4);
  else if (w.endsWith("ement") && w.length > 6) w = w.slice(0, -5);
  else if (w.endsWith("ment") && w.length > 5) w = w.slice(0, -4);
  else if (w.endsWith("ness") && w.length > 5) w = w.slice(0, -4);
  else if (w.endsWith("tion") && w.length > 5) w = w.slice(0, -3) + "t";
  else if (w.endsWith("sion") && w.length > 5) w = w.slice(0, -3) + "s";
  else if (w.endsWith("able") && w.length > 5) w = w.slice(0, -4);
  else if (w.endsWith("ible") && w.length > 5) w = w.slice(0, -4);
  else if (w.endsWith("ing") && w.length > 5) {
    w = w.slice(0, -3);
    if (w.length > 2 && w[w.length - 1] === w[w.length - 2]) w = w.slice(0, -1);
  } else if (w.endsWith("ed") && w.length > 4) {
    w = w.slice(0, -2);
    if (w.length > 2 && w[w.length - 1] === w[w.length - 2]) w = w.slice(0, -1);
  } else if (w.endsWith("er") && w.length > 4) {
    w = w.slice(0, -2);
  } else if (w.endsWith("ly") && w.length > 4) {
    w = w.slice(0, -2);
  } else if (w.endsWith("al") && w.length > 4) {
    w = w.slice(0, -2);
  }

  // Collapse trailing silent 'e' on longer roots so "retrieve" and "retrieving" align
  if (w.endsWith("e") && w.length > 4) {
    w = w.slice(0, -1);
  }
  return w;
}

export function isStopword(word: string): boolean {
  return STOPWORDS.has(word);
}

/** Tokenize text preserving exact character offsets for inline highlighting. */
export function tokenizeWithSpans(
  text: string,
  options?: { removeStopwords?: boolean; stem?: boolean }
): TokenSpan[] {
  const removeStops = options?.removeStopwords ?? true;
  const doStem = options?.stem ?? true;
  const regex = /[A-Za-z0-9][A-Za-z0-9_'-]*/g;
  const tokens: TokenSpan[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];
    const normalized = raw.toLowerCase().replace(/^['-]+|['-]+$/g, "");
    if (!normalized) continue;
    if (removeStops && STOPWORDS.has(normalized)) continue;
    tokens.push({
      raw,
      normalized,
      stem: doStem ? stemWord(normalized) : normalized,
      start: match.index,
      end: match.index + raw.length,
    });
  }
  return tokens;
}

export function tokenizeTerms(
  text: string,
  options?: { removeStopwords?: boolean; stem?: boolean }
): string[] {
  return tokenizeWithSpans(text, options).map((t) => t.stem);
}

/**
 * Extract subword character 4-grams for morphological similarity in our
 * SVD/LSA dense embedding space without noisy 3-gram suffix collisions.
 */
export function extractCharNgrams(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  const grams: string[] = [];
  for (const w of words) {
    const padded = `<${w}>`;
    if (padded.length < 4) continue;
    for (let i = 0; i <= padded.length - 4; i++) {
      grams.push(`#${padded.slice(i, i + 4)}`);
    }
  }
  return grams;
}

export function splitSentences(text: string): Array<{ text: string; start: number; end: number }> {
  const results: Array<{ text: string; start: number; end: number }> = [];
  // Keep markdown lines or punctuation-terminated sentences cleanly separated
  const regex = /[^.!?\n]+(?:[.!?]+|$)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const leadWs = raw.indexOf(trimmed);
    const start = match.index + leadWs;
    results.push({
      text: trimmed,
      start,
      end: start + trimmed.length,
    });
  }
  return results;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}
