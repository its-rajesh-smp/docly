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
 * Match images, table rows and saved summaries to their positions on each page.
 * @param records Extracted page data in document order.
 * @param byHash Signed image previews indexed by their digest.
 */
export function buildPreviewPages(
  records: PreviewRecords,
  byHash: ReadonlyMap<string, SignedPreviewImage>,
) {
  return records.map((page) => {
    const { pageNumber, text, images, tableRows } = page;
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

    const metadata = Array.isArray(page.tables) ? page.tables : [];
    const tableSummaries = tables.map((_, index) => {
      const table = metadata[index];

      if (!table || typeof table !== 'object' || Array.isArray(table)) {
        return null;
      }

      return typeof table.summary === 'string'
        ? table.summary.trim() || null
        : null;
    });

    return { pageNumber, text, images: visible, tables, tableSummaries };
  });
}
