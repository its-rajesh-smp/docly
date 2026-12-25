import type { ParsedContent } from '../extraction.types.js';

/**
 * Inserts an unanchored image at the next block below it, preserving the
 * parser's existing reading order for the rest of the page.
 * @param content Page containing the image and its neighbors.
 * @param imageIndex Position in the page's image list.
 */
export function placeImage(content: ParsedContent, imageIndex: number) {
  const { blocks, images } = content;
  const { bounds } = images[imageIndex];
  const next = bounds
    ? blocks.findIndex((block) => {
        const box = block.bounds;

        if (!box) {
          return false;
        }

        return box.y > bounds.y || (box.y === bounds.y && box.x > bounds.x);
      })
    : -1;

  const position = next < 0 ? blocks.length : next;
  blocks.splice(position, 0, { type: 'image', imageIndex, bounds });
}
