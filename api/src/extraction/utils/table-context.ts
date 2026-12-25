import type { ExtractedBlock } from '../extraction.types.js';

/**
 * Limits label recovery to the six preceding lines. Prose after a grid
 * may introduce a different table and must not supply this one's labels.
 * @param blocks Source blocks for the current page.
 * @param index Position of the table in the block list.
 */
export function tableContext(blocks: ExtractedBlock[], index: number) {
  const previous = blocks[index - 1];

  if (previous?.type !== 'paragraph') {
    return [];
  }

  return previous.text.split('\n').slice(-6);
}
