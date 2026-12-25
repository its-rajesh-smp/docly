import type {
  ParsingGetResponse,
  TableItem,
} from '@llamaindex/llama-cloud/resources/parsing';
import { Document, MarkdownNodeParser } from 'llamaindex';
import { basename } from 'node:path';
import type {
  ExtractedBlock,
  ExtractedContent,
  ExtractedTable,
} from '../extraction.types.js';

/**
 * Converts page Markdown into heading-aware sections using LlamaIndexTS.
 * @param markdown Provider Markdown in reading order.
 * @param pageNumber Physical page supplied by LlamaParse.
 */
function sections(markdown: string, pageNumber: number): ExtractedBlock[] {
  const document = new Document({ text: markdown, metadata: { pageNumber } });
  const nodes = new MarkdownNodeParser().getNodesFromDocuments([document]);

  return nodes.map((node) => {
    const headers = Object.entries(node.metadata).filter(([key]) =>
      key.startsWith('Header_'),
    );
    const level = Number(headers.at(-1)?.[0].slice(7));
    const parents = headers.slice(0, -1).map(([, title]) => title);

    // LlamaIndexTS moves the heading depth into metadata and strips its Markdown prefix.
    return {
      type: 'markdown',
      text: level ? '#'.repeat(level) + ' ' + node.text : node.text,
      headingPath: ['/', ...parents.map((title) => title + '/')].join(''),
    };
  });
}

/**
 * Preserves every source row because the structured result does not flag headers.
 * @param item Table returned by LlamaParse.
 * @param pageNumber Fallback page for tables that fit on a single page.
 */
function mapTable(item: TableItem, pageNumber: number): ExtractedTable {
  const width = item.rows.reduce((max, row) => Math.max(max, row.length), 0);
  const columns = Array.from({ length: width }, (_, i) => 'Column ' + (i + 1));
  const rows = item.rows.map((row) =>
    columns.map((_, i) => {
      const value = row[i]?.toString();

      return value?.trim() ? value : null;
    }),
  );

  return { columns, rows, sourcePages: item.merged_from_pages ?? [pageNumber] };
}

/**
 * Joins the two page views and downloads images before their signed URLs expire.
 * @param result Completed LlamaParse job with Markdown, items and image metadata.
 * @param signal Overall extraction deadline shared by image requests.
 * @throws If a page is incomplete or an image cannot be downloaded.
 */
export async function mapExtraction(
  result: ParsingGetResponse,
  signal: AbortSignal,
) {
  if (!result.markdown?.pages.length || !result.items) {
    throw new Error('No document pages returned');
  }

  const layouts = new Map(
    result.items.pages.map((page) => [page.page_number, page]),
  );
  const imagePages = new Map<string, ExtractedContent>();
  const contents: ExtractedContent[] = [];

  for (const page of result.markdown.pages) {
    const pageNumber = page.page_number;
    const layout = layouts.get(pageNumber);

    if (!page.success || !layout?.success) {
      throw new Error('Incomplete page extraction');
    }

    layouts.delete(pageNumber);

    const content: ExtractedContent = {
      metadata: { pageNumber },
      blocks: sections(page.markdown, pageNumber),
      tables: [],
      images: [],
    };
    contents.push(content);

    for (const item of layout.items) {
      if (item.type === 'table' && !item.merged_into_page && item.rows.length) {
        // Markdown normally includes the grid already. Only render a fallback if absent.
        if (!page.markdown.trim()) {
          content.blocks.push({
            type: 'table',
            tableIndex: content.tables.length,
          });
        }

        content.tables.push(mapTable(item, pageNumber));
      }

      if (item.type === 'image') {
        imagePages.set(basename(item.url.split('?')[0]), content);
      }

      for (const box of item.bbox ?? []) {
        if (box.image_filename) {
          imagePages.set(box.image_filename, content);
        }
      }
    }
  }

  if (layouts.size) {
    throw new Error('Missing page Markdown');
  }

  // Keep originals without a known location separate to avoid false page citations.
  const unplaced: ExtractedContent = {
    metadata: {},
    blocks: [],
    images: [],
    tables: [],
  };

  for (const image of result.images_content_metadata?.images ?? []) {
    if (!image.presigned_url) {
      throw new Error('Missing image download URL');
    }

    const response = await fetch(image.presigned_url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
    });

    if (!response.ok) {
      throw new Error('Image download failed');
    }

    const bytes = Buffer.from(await response.arrayBuffer());
    const mimeType =
      image.content_type ??
      response.headers.get('content-type') ??
      'application/octet-stream';
    const target = imagePages.get(image.filename) ?? unplaced;

    target.blocks.push({ type: 'image', imageIndex: target.images.length });
    target.images.push({ bytes, mimeType });
  }

  if (unplaced.images.length) {
    contents.push(unplaced);
  }

  return contents;
}
