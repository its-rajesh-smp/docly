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

type Cell = { x: number; right: number; text: string };
type Row = Cell[];
type Grid = { rows: Row[]; page: number; last: number; context: string };

function aligned(a: Row, b: Row) {
  return (
    a.length === b.length &&
    a.every(
      (c, i) =>
        Math.abs(c.x - b[i].x) < 6 || Math.abs(c.right - b[i].right) < 6,
    )
  );
}

function pageRows(items: StructuredTextItem[]) {
  const lines: StructuredTextItem[][] = [];
  for (const item of items
    .filter((i) => i.str.trim())
    .sort((a, b) => b.y - a.y)) {
    const last = lines.at(-1);
    if (last && Math.abs(last[0].y - item.y) < 2) last.push(item);
    else lines.push([item]);
  }
  return lines
    .map((line) => {
      const cells: Row = [];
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
    })
    .filter((row) => !/^page\s+\d+(?:\s+of\s+\d+)?$/i.test(row.at(-1)!.text));
}

const values = (row: Row) => row.map((c) => c.text);
const numeric = (s: string) => /^[(+−-]?\s*[$€£]?\s*\d/.test(s);
function header(rows: Row[]) {
  const [first, ...rest] = rows;
  return (
    rest.length > 0 &&
    first.some(
      (cell, i) =>
        !numeric(cell.text) && rest.every((row) => numeric(row[i].text)),
    ) &&
    !first.some((c) => numeric(c.text))
  );
}

function recoverLabels(context: string, row: Row) {
  // Only assign ordered labels when the document explicitly supplies the order.
  const list = context.match(
    /(?:columns?(?:\s+(?:are|include|from left to right))?|headers?)\s*[:：]\s*([^\n]+)/i,
  );
  const labels = list?.[1].replace(/\.$/, '').split(/\s*[,;|]\s*/);
  if (labels?.length === row.length && labels.every(Boolean)) return labels;
  const names = row.map((_, i) => 'Column ' + (i + 1));
  for (const match of context.matchAll(
    /\bcolumn\s+(\d+)\s*(?:is|means|represents|:|=)\s*([^.;,\n]+)/gi,
  )) {
    const index = Number(match[1]) - 1;
    if (index >= 0 && index < names.length) names[index] = match[2].trim();
  }
  if (
    names[0] === 'Column 1' &&
    !numeric(row[0].text) &&
    row.slice(1).every((c) => numeric(c.text)) &&
    /\b(?:by department|departments?)\b/i.test(context)
  )
    names[0] = 'Department';
  return names;
}

function renderGrid(grid: Grid): Block {
  const rows = grid.rows.map(values);
  const missing = !header(grid.rows);
  if (missing) rows.unshift(recoverLabels(grid.context, grid.rows[0]));
  const block = table(rows, grid.page);
  const span =
    grid.last > grid.page ? 'Pages ' + grid.page + '–' + grid.last : '';
  block.text = [span, missing && grid.context, block.text]
    .filter(Boolean)
    .join('\n\n');
  return block;
}

export function pdfPages(pages: StructuredTextItem[][], start = 1) {
  const output: (Block | Grid)[] = [];
  pages.forEach((items, index) => {
    const page = start + index;
    const rows = pageRows(items);
    for (let i = 0; i < rows.length;) {
      const first = rows[i];
      let j = i + 1;
      while (first.length > 1 && j < rows.length && aligned(first, rows[j]))
        j++;
      const group = rows.slice(i, j);
      const prev = output.at(-1);
      const before =
        prev && 'text' in prev
          ? prev.text.split('\n').slice(-6).join('\n')
          : '';
      const prior =
        before && /^table\b.*continued/i.test(before) ? output.at(-2) : prev;
      if (
        first.length > 1 &&
        prior &&
        'rows' in prior &&
        prior.last === page - 1 &&
        (i === 0 || (i === 1 && /continued/i.test(before))) &&
        aligned(prior.rows.at(-1)!, first)
      ) {
        const repeated =
          values(first).join('|') === values(prior.rows[0]).join('|') &&
          header(prior.rows);
        const body = repeated ? group.slice(1) : group;
        const tail = prior.rows.at(-1)!;
        if (
          body.length &&
          (repeated || !header(group)) &&
          body[0].every((c, k) => numeric(c.text) === numeric(tail[k].text))
        ) {
          prior.rows.push(...body);
          prior.last = page;
          i = j;
          continue;
        }
      }
      if (group.length > 1) {
        output.push({ rows: group, page, last: page, context: before });
      } else {
        const line = values(first).join(' ');
        if (prev && 'text' in prev && prev.pageNumber === page)
          prev.text += '\n' + line;
        else output.push({ text: line, pageNumber: page });
      }
      i = j;
    }
  });
  return output.map((item) => ('rows' in item ? renderGrid(item) : item));
}

export function pdfBlocks(items: StructuredTextItem[], pageNumber: number) {
  return pdfPages([items], pageNumber);
}

export async function extractDocument(bytes: Buffer, type: string) {
  const blocks: Block[] = [];
  const images: Image[] = [];
  if (type === 'application/pdf') {
    const pdf = await readPdf(bytes);
    blocks.push(...pdfPages(pdf.items));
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
