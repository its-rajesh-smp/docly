import type { ExtractedBlock } from '../extraction.types.js';

/**
 * Collects adjacent prose without crossing a figure, table or section boundary.
 * @param blocks Blocks in document order.
 * @param index Position of the table in the block list.
 */
export function tableContext(blocks: ExtractedBlock[], index: number) {
  const nearby: string[] = [];

  for (const direction of [-1, 1]) {
    for (let step = 1; step <= 4; step++) {
      const neighbor = blocks[index + direction * step];

      if (neighbor?.type === 'rule') {
        continue;
      }

      if (
        !neighbor ||
        !['heading', 'paragraph', 'list_item'].includes(neighbor.type) ||
        (neighbor.type === 'heading' && direction === 1) ||
        !('text' in neighbor)
      ) {
        break;
      }

      nearby.push(neighbor.text);

      if (neighbor.type === 'heading') {
        break;
      }
    }
  }

  return nearby;
}
