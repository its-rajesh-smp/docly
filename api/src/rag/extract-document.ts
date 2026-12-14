import type { StructuredTextItem } from 'unpdf';
import { parse } from 'csv-parse/sync';
import { readPdf } from './vector-images.js';

type Image = {
  data: Uint8Array;
  format: string;
  pageNumber?: number;
  bounds?: number[];
};
type Block = { text: string; pageNumber?: number; table?: boolean };

function table(rows: string[][], pageNumber?: number): Block {
  const width = rows.reduce((n, row) => Math.max(n, row.length), 0);
  const lines = rows.map(
    (row) =>
      '| ' +
      Array.from({ length: width }, (_, i) =>
        (row[i] ?? '').replaceAll('|', '\\|').replace(/\r?\n/g, '<br>'),
      ).join(' | ') +
      ' |',
  );
  lines.splice(1, 0, '| ' + '--- | '.repeat(width).trim());
  return { text: lines.join('\n'), pageNumber, table: true };
}

// Infer simple tables from consecutive lines with aligned column starts.
export function pdfBlocks(items: StructuredTextItem[], pageNumber: number) {
  const lines: StructuredTextItem[][] = [];
  for (const item of items
    .filter((i) => i.str.trim())
    .sort((a, b) => b.y - a.y)) {
    const last = lines.at(-1);
    if (last && Math.abs(last[0].y - item.y) < 2) last.push(item);
    else lines.push([item]);
  }
  const rows = lines.map((line) => {
    const cells: { x: number; text: string }[] = [];
    let end = -Infinity;
    for (const item of line.sort((a, b) => a.x - b.x)) {
      const gap = item.x - end;
      if (gap > Math.max(8, item.fontSize))
        cells.push({ x: item.x, text: item.str });
      else cells[cells.length - 1].text += (gap > 1 ? ' ' : '') + item.str;
      end = item.x + item.width;
    }
    return cells;
  });
  const blocks: Block[] = [];
  for (let i = 0; i < rows.length;) {
    const first = rows[i];
    let j = i + 1;
    while (
      first.length > 1 &&
      j < rows.length &&
      rows[j].length === first.length &&
      first.every((cell, k) => Math.abs(cell.x - rows[j][k].x) < 8)
    )
      j++;
    if (j > i + 1)
      blocks.push(
        table(
          rows.slice(i, j).map((row) => row.map((c) => c.text)),
          pageNumber,
        ),
      );
    else {
      const line = first.map((c) => c.text).join(' ');
      const prev = blocks.at(-1);
      if (prev && !prev.table) prev.text += '\n' + line;
      else blocks.push({ text: line, pageNumber });
    }
    i = j;
  }
  return blocks;
}

export async function extractDocument(bytes: Buffer, type: string) {
  const blocks: Block[] = [];
  const images: Image[] = [];
  if (type === 'application/pdf') {
    const pdf = await readPdf(bytes);
    pdf.items.forEach((items, i) => blocks.push(...pdfBlocks(items, i + 1)));
    images.push(...pdf.images);
  } else if (type === 'text/plain')
    blocks.push({ text: bytes.toString('utf8') });
  else if (type === 'text/csv') {
    const rows = parse(bytes, {
      bom: true,
      skip_empty_lines: true,
      relax_column_count: true,
    }) as string[][];
    if (rows.length) blocks.push(table(rows, 1));
  } else if (type.endsWith('wordprocessingml.document')) {
    const { default: mammoth } = await import('mammoth');
    const { load } = await import('cheerio');
    const html = await mammoth.convertToHtml(
      { buffer: bytes },
      {
        convertImage: mammoth.images.imgElement(async (image) => {
          images.push({
            data: await image.read(),
            format: image.contentType.split('/')[1],
          });
          return { src: '' };
        }),
      },
    );
    const $ = load(html.value);
    $('table').each((_, t) => {
      const rows = $(t)
        .find('tr')
        .toArray()
        .map((r) =>
          $(r)
            .children('td,th')
            .toArray()
            .map((c) => $(c).text()),
        );
      if (rows.length) blocks.push(table(rows));
      $(t).remove();
    });
    blocks.push({
      text: $('p,h1,h2,h3,h4,h5,h6,li')
        .toArray()
        .map((el) => $(el).text())
        .join('\n'),
    });
  } else if (type.endsWith('spreadsheetml.sheet')) {
    const { default: Excel } = await import('exceljs');
    const book = new Excel.Workbook();
    await book.xlsx.load(new Uint8Array(bytes).buffer);
    book.worksheets.forEach((sheet, i) => {
      const rows: string[][] = [];
      sheet.eachRow((row) => {
        const values: string[] = [];
        row.eachCell((cell, index) => {
          values[index - 1] = cell.text;
        });
        rows.push(values);
      });
      if (rows.length) blocks.push(table(rows, i + 1));
      for (const ref of sheet.getImages()) {
        const image = book.getImage(Number(ref.imageId));
        if (image.buffer)
          images.push({
            data: Buffer.from(image.buffer),
            format: image.extension,
            pageNumber: i + 1,
          });
      }
    });
  } else throw new Error('Unsupported document');
  const tables = blocks
    .filter((b) => b.table)
    .map((b) => ({ markdown: b.text, pageNumber: b.pageNumber }));
  const chunks = [];
  for (const { text, pageNumber, table } of blocks) {
    const chars = Array.from(text.trim());
    for (let start = 0; start < chars.length; start += 1350) {
      const markdown = chars
        .slice(start, table ? undefined : start + 1500)
        .join('');
      chunks.push({
        markdown,
        table,
        metadata: { pageNumber, chunkIndex: chunks.length },
      });
      if (table || start + 1500 >= chars.length) break;
    }
  }
  return { chunks, tables, images };
}
