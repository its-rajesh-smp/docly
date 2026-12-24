import { randomUUID } from 'node:crypto';
import { Prisma } from '../../generated/prisma/client.js';
import type { Calculation } from '../calculation.schema.js';
import type { UserContent } from 'ai';
import type { StructuredTextItem } from 'unpdf';
import type {
  Chunk,
  ChunkBatch,
  IndexedChunk,
  Source,
  TableRow,
} from '../rag.types.js';

const CHUNK_SIZE = 1500;
const OVERLAP = 150;
const SUMMARY_TEXT_LIMIT = 64;
const SUMMARY_IMAGE_LIMIT = 4;
const Decimal = Prisma.Decimal.clone({ precision: 90 });

/**
 * Computes a two-value result with decimal arithmetic and rounds at the end.
 * @param request Verified operands, operation and requested decimal places.
 * @returns Formatted decimal result or null for division by zero.
 */
export function calculate(request: Calculation) {
  const left = new Decimal(request.left.value);
  const right = new Decimal(request.right.value);

  if (
    right.isZero() &&
    ['divide', 'percent', 'growth'].includes(request.operation)
  ) {
    return null;
  }

  const operations = {
    add: () => left.plus(right),
    subtract: () => left.minus(right),
    multiply: () => left.times(right),
    divide: () => left.div(right),
    percent: () => left.times(100).div(right),
    growth: () => left.minus(right).times(100).div(right),
  };

  return operations[request.operation]().toFixed(request.precision ?? 2);
}

/**
 * Samples evenly across a document, including its first and last sections.
 * @param chunks Ordered chunks of the same input type.
 * @param limit Maximum number of sections to include.
 */
function sampleChunks(chunks: Chunk[], limit: number) {
  if (chunks.length <= limit) return chunks;

  const stride = (chunks.length - 1) / (limit - 1);

  return Array.from(
    { length: limit },
    (_, index) => chunks[Math.round(index * stride)],
  );
}

/**
 * Builds a bounded summary request while preserving the original reading order.
 * @param chunks Extracted text, tables and images from one file version.
 */
export function summaryContent(chunks: Chunk[]): UserContent {
  const selected = new Set([
    ...sampleChunks(
      chunks.filter((chunk) => !chunk.image),
      SUMMARY_TEXT_LIMIT,
    ),
    ...sampleChunks(
      chunks.filter((chunk) => chunk.image),
      SUMMARY_IMAGE_LIMIT,
    ),
  ]);

  const content: UserContent = [];

  // Walk the original document so sampled images stay in order with the surrounding text.
  for (const chunk of chunks) {
    if (!selected.has(chunk)) continue;

    if (chunk.image) {
      content.push({
        type: 'file',
        data: chunk.image.data,
        mediaType: chunk.image.mimeType,
      });
    } else {
      const sheet = chunk.metadata.sheet;

      content.push({
        type: 'text',
        text: sheet ? `Sheet: ${sheet}\n${chunk.content}` : chunk.content,
      });
    }
  }

  return content;
}

/**
 * Assigns each chunk a document-wide index and links its rows before insertion.
 * @param chunks One batch of indexed chunks in source order.
 * @param start Document-wide index of the first chunk in this batch.
 * @returns Embeddings and their associated table rows.
 */
export function prepareChunkBatch(
  chunks: IndexedChunk[],
  start: number,
): ChunkBatch {
  const batch: ChunkBatch = { embeddings: [], rows: [] };

  for (let i = 0; i < chunks.length; i++) {
    const { rows, ...chunk } = chunks[i];
    const id = randomUUID();

    batch.embeddings.push({ id, chunkIndex: start + i, ...chunk });

    for (const row of rows ?? []) {
      batch.rows.push({ ...row, embeddingId: id });
    }
  }

  return batch;
}

/**
 * Splits text on Unicode character boundaries with overlapping context.
 * @param text Extracted text from one page or document.
 * @param source Location of the text in the original file.
 */
export function textChunks(text: string, source: Source = {}): Chunk[] {
  const chunks: Chunk[] = [];
  let window: string[] = [];

  for (const char of text.replaceAll('\0', '').trim()) {
    if (window.length === CHUNK_SIZE) {
      chunks.push({ kind: 'TEXT', content: window.join(''), metadata: source });

      // Retain context for sentences that cross the chunk boundary.
      window = window.slice(-OVERLAP);
    }

    window.push(char);
  }

  if (window.length) {
    chunks.push({ kind: 'TEXT', content: window.join(''), metadata: source });
  }

  return chunks;
}

/**
 * Groups rows into searchable chunks and keeps the original cell strings for each row.
 * @param cells Rows including the header, with empty cells kept in position.
 * @param source Page, worksheet or table containing these cells.
 */
export function tableChunks(cells: string[][], source: Source): Chunk[] {
  if (!cells.length) return [];

  const [header, ...body] = cells.map((row) =>
    row.map((value) => value.replaceAll('\0', '')),
  );

  const width = cells.reduce((max, row) => Math.max(max, row.length), 0);

  // Duplicate column names would overwrite earlier cells when rows become JSON objects.
  const used = new Set<string>();

  const columns = Array.from({ length: width }, (_, i) => {
    const base = header[i]?.trim() || 'Column ' + (i + 1);
    let key = base;

    for (let n = 2; used.has(key); n++) key = base + ' (' + n + ')';

    used.add(key);

    return key;
  });

  const heading = columns.join(' | ');

  if (!body.length) return textChunks(header.join(' '), source);

  const chunks: Chunk[] = [];
  let rows: TableRow[] = [];
  let content = heading;

  for (const [index, row] of body.entries()) {
    const data = Object.fromEntries(
      columns.map((key, i) => [key, row[i] ?? null]),
    );

    rows.push({ rowNumber: index + 1, data });
    content += '\n' + row.join(' | ');

    const next = body[index + 1];

    if (next && content.length + next.join(' | ').length + 1 <= CHUNK_SIZE) {
      continue;
    }

    const metadata = {
      ...source,
      columns,
      firstRow: rows[0].rowNumber,
      lastRow: index + 1,
    };

    // A wide row can span several vectors. Persist its structured data only once.
    for (const part of textChunks(content, metadata)) {
      chunks.push({ ...part, kind: 'TABLE', rows });
      rows = [];
    }

    content = heading;
  }

  return chunks;
}

/**
 * Groups nearby PDF glyphs into lines and separates columns at wider gaps.
 * @param items Positioned text items from one PDF page.
 */
function pageRows(items: StructuredTextItem[]) {
  const lines: StructuredTextItem[][] = [];

  for (const item of items
    .filter((i) => i.str.trim())
    .sort((a, b) => b.y - a.y)) {
    const last = lines.at(-1);

    if (last && Math.abs(last[0].y - item.y) < 2) {
      last.push(item);
    } else {
      lines.push([item]);
    }
  }

  return lines.map((line) => {
    const cells: { x: number; right: number; text: string }[] = [];

    for (const item of line.sort((a, b) => a.x - b.x)) {
      const prev = cells.at(-1);
      const right = item.x + item.width;

      if (!prev || item.x - prev.right > Math.max(8, item.fontSize)) {
        cells.push({ x: item.x, right, text: item.str.trim() });
      } else {
        prev.text += (item.x > prev.right ? ' ' : '') + item.str.trim();
        prev.right = right;
      }
    }

    return cells;
  });
}

/**
 * Separates aligned PDF tables from surrounding prose while keeping page references.
 * @param items Positioned text from one PDF page.
 * @param pageNumber One-based source page.
 */
export function pdfChunks(items: StructuredTextItem[], pageNumber: number) {
  const rows = pageRows(items);

  const chunks: Chunk[] = [];
  let prose: string[] = [];
  let table = 0;

  for (let i = 0; i < rows.length;) {
    const first = rows[i];
    let end = i + 1;

    // Numeric columns often align on the right and text columns on the left.
    while (
      first.length > 1 &&
      rows[end]?.length === first.length &&
      first.every(
        (cell, k) =>
          Math.abs(cell.x - rows[end][k].x) < 6 ||
          Math.abs(cell.right - rows[end][k].right) < 6,
      )
    ) {
      end++;
    }

    if (end === i + 1) {
      prose.push(first.map((cell) => cell.text).join(' '));
    } else {
      chunks.push(...textChunks(prose.join('\n'), { pageNumber }));
      prose = [];

      const cells = rows
        .slice(i, end)
        .map((row) => row.map((cell) => cell.text));

      // Keep numeric first rows as data when a table continues on another page.
      if (cells[0].some((value) => /^[($€£+-]?\d/.test(value))) {
        cells.unshift(first.map((_, index) => 'Column ' + (index + 1)));
      }

      chunks.push(...tableChunks(cells, { pageNumber, table: ++table }));
    }

    i = end;
  }

  return chunks.concat(textChunks(prose.join('\n'), { pageNumber }));
}

/**
 * Prepares visual evidence for embedding without storing a second copy of the file.
 * @param bytes Encoded image bytes.
 * @param mimeType Image format accepted by the embedding model.
 * @param source Location within the original document.
 */
export function imageChunk(
  bytes: Uint8Array,
  mimeType: string,
  source: Source,
): Chunk {
  return {
    kind: 'IMAGE',
    content: source.pageNumber
      ? 'Page ' + source.pageNumber
      : 'Image ' + source.image,
    metadata: source,
    image: { mimeType, data: Buffer.from(bytes).toString('base64') },
  };
}
