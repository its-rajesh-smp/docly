import mupdf from 'mupdf';
import type { ExtractedPage } from '../../ingestion/ingestion.types.js';

const MAX_IMAGE_WIDTH = 720;

/**
 * Keep PDF text literal without turning paragraphs into code blocks.
 * @param value Untrusted document text.
 */
function escapeText(value: string) {
  return value
    .replace(/[&<>]/g, (char) => `&#${char.charCodeAt(0)};`)
    .replace(/[\\|`*_[\]~#]/g, '\\$&')
    .replace(/[\r\n]+/g, ' ');
}

/**
 * Replace a complete run of extracted table values with a readable Markdown table.
 * @param page Source page with native text and detected tables.
 */
function renderText(page: ExtractedPage) {
  const lines = page.text.split(/\r?\n/).map((line) => line.trim());
  const extraTables: string[] = [];

  for (const table of page.tables) {
    const [first, ...rest] = table.rows;
    const separator = first.map(() => '---');
    const rows = [first, separator, ...rest];
    const markdown = rows
      .map((row) => '| ' + row.map(escapeText).join(' | ') + ' |')
      .join('\n');

    // Only replace an exact sequence so imperfect detection cannot erase prose.
    const values = table.rows.flat().filter(Boolean);
    const start = lines.indexOf(values[0]);
    let end = start;

    for (const value of values) {
      while (lines[end] === '') end++;

      if (lines[end] !== value) break;

      end++;
    }

    const matched =
      start >= 0 &&
      lines.slice(start, end).filter(Boolean).length === values.length;

    if (matched) {
      lines.splice(start, end - start, '', markdown, '');
    } else {
      extraTables.push(markdown);
    }
  }

  const text = lines
    .map((line) => (line.includes('\n') ? line : escapeText(line)))
    .join('\n');

  return [text.trim(), ...extraTables].filter(Boolean).join('\n\n');
}

/**
 * Embed each unique PNG and show its summary and transcript when available.
 * @param name Original PDF display name.
 * @param pages Extracted pages in source order.
 */
export function renderReport(name: string, pages: ExtractedPage[]) {
  const body = [`# ${escapeText(name)}`];
  const references: string[] = [];

  for (const page of pages) {
    const text = renderText(page);

    body.push(`## Page ${page.pageNumber}`);

    if (text) body.push(text);

    for (const [index, image] of page.images.entries()) {
      if (!image.hash || image.status === 'filtered') continue;

      body.push(
        `![Page ${page.pageNumber}, image ${index + 1}][img-${image.hash}]`,
      );

      if (image.status === 'candidate') {
        const png = reportImage(Buffer.from(image.pngBase64, 'base64'));

        references.push(`[img-${image.hash}]: data:image/png;base64,${png}`);

        if (image.analysis) {
          const { summary, transcription } = image.analysis;

          body.push(`**Image summary**\n\n${escapeText(summary)}`);

          if (transcription.trim()) {
            const lines = transcription.split(/\r?\n/).map(escapeText);

            body.push(`**Transcription**\n\n${lines.join('  \n')}`);
          }
        }
      }
    }
  }

  return [...body, references.join('\n')].join('\n\n') + '\n';
}

/**
 * Resize only the report copy since standard Markdown lacks image sizing.
 * @param bytes Full-resolution PNG.
 * @returns Base64 PNG at its original aspect ratio.
 */
export function reportImage(bytes: Uint8Array) {
  const image = new mupdf.Image(bytes);

  try {
    if (image.getWidth() <= MAX_IMAGE_WIDTH) {
      return Buffer.from(bytes).toString('base64');
    }

    const scale = MAX_IMAGE_WIDTH / image.getWidth();
    const height = Math.max(1, Math.round(image.getHeight() * scale));
    const bitmap = new mupdf.Pixmap(
      mupdf.ColorSpace.DeviceRGB,
      [0, 0, MAX_IMAGE_WIDTH, height],
      true,
    );

    try {
      bitmap.clear();
      const device = new mupdf.DrawDevice(mupdf.Matrix.identity, bitmap);

      try {
        device.fillImage(image, mupdf.Matrix.scale(MAX_IMAGE_WIDTH, height), 1);
        device.close();
      } finally {
        device.destroy();
      }

      return Buffer.from(bitmap.asPNG()).toString('base64');
    } finally {
      bitmap.destroy();
    }
  } finally {
    image.destroy();
  }
}
