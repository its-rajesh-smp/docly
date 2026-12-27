import type { FileRepository } from '../file.repository.js';

type PreviewRecords = Awaited<ReturnType<FileRepository['previewPages']>>;

export interface SignedPreviewImage {
  hash: string;
  width: number;
  height: number;
  url: string;
  summary: string | null;
}

/**
 * Resolve visible image placements and group ordered table rows by page.
 * @param records Extracted page data in document order.
 * @param byHash Signed image previews indexed by their digest.
 */
export function buildPreviewPages(
  records: PreviewRecords,
  byHash: ReadonlyMap<string, SignedPreviewImage>,
) {
  return records.map(({ pageNumber, text, images, tableRows }) => {
    const placements = Array.isArray(images) ? images : [];
    const visible: (SignedPreviewImage & { source: 'vector' | 'embedded' })[] =
      [];

    for (const image of placements) {
      if (!image || typeof image !== 'object' || Array.isArray(image)) {
        continue;
      }

      if (image.status !== 'filtered' && typeof image.hash === 'string') {
        const asset = byHash.get(image.hash);

        if (asset) {
          visible.push({
            ...asset,
            source: image.source === 'vector' ? 'vector' : 'embedded',
          });
        }
      }
    }

    const tables: string[][][] = [];

    for (const { tableIndex, data } of tableRows) {
      if (!Array.isArray(data)) continue;

      const rows = (tables[tableIndex] ??= []);
      rows.push(data.map(String));
    }

    return { pageNumber, text, images: visible, tables };
  });
}
