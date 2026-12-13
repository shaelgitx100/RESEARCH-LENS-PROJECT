export const CHUNK_LIMITS = {
  maxChunkChars: Math.max(8_000, Number(process.env.GEMINI_MAX_CHUNK_CHARS) || 32_000),
  chunkOverlapChars: 1_200,
  maxChunksPerPaper: Math.max(1, Number(process.env.GEMINI_MAX_CHUNKS_PER_PAPER) || 6),
};

export function estimateTokens(text: string): number {
  return Math.ceil((text || '').length / 4);
}

export interface DocumentChunk {
  index: number;
  total: number;
  text: string;
  pageRange: string;
}

/**
 * Split long extracted text into page-aware overlapping chunks so multi-section
 * papers can be summarized chunk-by-chunk and synthesized without truncation loss.
 */
export function splitIntoPageAwareChunks(
  sourceText: string,
  maxChunkChars = CHUNK_LIMITS.maxChunkChars,
  maxChunks = CHUNK_LIMITS.maxChunksPerPaper,
): DocumentChunk[] {
  const clean = (sourceText || '').trim();
  if (!clean) return [];
  if (clean.length <= maxChunkChars) {
    const pages = [...clean.matchAll(/\[Page\s+(\d+)\]/gi)].map((m) => Number(m[1]));
    const pageRange = pages.length ? `Pages ${pages[0]}-${pages[pages.length - 1]}` : 'Full document';
    return [{ index: 0, total: 1, text: clean, pageRange }];
  }

  const rawChunks: string[] = [];
  let cursor = 0;
  while (cursor < clean.length && rawChunks.length < maxChunks) {
    let end = Math.min(clean.length, cursor + maxChunkChars);
    if (end < clean.length) {
      // Prefer breaking on a [Page N] boundary or paragraph break near the end of the window.
      const windowSlice = clean.slice(cursor, end);
      const pageBreak = windowSlice.lastIndexOf('\n[Page ');
      const paraBreak = windowSlice.lastIndexOf('\n\n');
      const minBreak = Math.floor(maxChunkChars * 0.65);
      if (pageBreak > minBreak) end = cursor + pageBreak;
      else if (paraBreak > minBreak) end = cursor + paraBreak;
    }
    rawChunks.push(clean.slice(cursor, end).trim());
    if (end >= clean.length) break;
    cursor = Math.max(end - CHUNK_LIMITS.chunkOverlapChars, cursor + 1);
  }

  return rawChunks.map((chunkText, idx) => {
    const pages = [...chunkText.matchAll(/\[Page\s+(\d+)\]/gi)].map((m) => Number(m[1]));
    const pageRange = pages.length
      ? `Pages ${pages[0]}-${pages[pages.length - 1]}`
      : `Section ${idx + 1}/${rawChunks.length}`;
    return {
      index: idx,
      total: rawChunks.length,
      text: chunkText,
      pageRange,
    };
  });
}
