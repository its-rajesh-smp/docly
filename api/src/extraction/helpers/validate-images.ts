import { loadImage } from '@napi-rs/canvas';
import type { ParsedContent, ExtractedImage } from '../extraction.types.js';

/**
 * Drops broken images and tiny spacers without shifting references to later
 * figures. A corrupt illustration should not invalidate the surrounding text.
 * @param content Page, document or sheet updated before S3 keys are assigned.
 */
export async function validateImages(content: ParsedContent) {
  const valid: ExtractedImage[] = [];
  const indices = new Map<number, number>();

  for (const [index, image] of content.images.entries()) {
    if (!image.bytes.length) {
      continue;
    }

    try {
      const decoded = await loadImage(image.bytes);

      if (decoded.width < 6 || decoded.height < 4) {
        continue;
      }
    } catch {
      continue;
    }

    indices.set(index, valid.length);
    image.source ??= 'embedded';
    valid.push(image);
  }

  content.images = valid;
  content.blocks = content.blocks.filter((block) => {
    if (block.type !== 'image') {
      return true;
    }

    const mapped = indices.get(block.imageIndex);

    if (mapped === undefined) {
      return false;
    }

    block.imageIndex = mapped;
    return true;
  });
}
