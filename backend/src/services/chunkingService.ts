/**
 * Sliding window chunker to break research abstracts into high-signal segments.
 * This increases the precision of the ranking and synthesis phases.
 */
export interface TextChunk {
  content: string;
  sourceId: string; // DOI, URL, or PMID
  sourceTitle: string;
  type: 'publication' | 'trial';
}

export const chunkText = (
  text: string, 
  sourceId: string, 
  sourceTitle: string, 
  type: 'publication' | 'trial',
  chunkSize: number = 400,
  overlap: number = 100
): TextChunk[] => {
  if (!text || text.length <= chunkSize) {
    return [{ content: text, sourceId, sourceTitle, type }];
  }

  const chunks: TextChunk[] = [];
  let start = 0;

  while (start < text.length) {
    const end = Math.min(start + chunkSize, text.length);
    let chunk = text.substring(start, end);
    
    // Attempt to end on a space/sentence for cleaner cuts
    if (end < text.length) {
      const lastSpace = chunk.lastIndexOf(' ');
      if (lastSpace > chunkSize * 0.8) {
        chunk = chunk.substring(0, lastSpace);
      }
    }

    chunks.push({
      content: chunk.trim(),
      sourceId,
      sourceTitle,
      type
    });

    start += (chunk.length - overlap);
    if (start >= text.length - overlap) break;
  }

  return chunks;
};
