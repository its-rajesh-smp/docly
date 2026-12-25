import type {
  ExtractedContent,
  ExtractedTable,
} from '../../extraction/extraction.types.js';

/**
 * Keeps extracted cell values from changing the Markdown table layout.
 * @param value Original cell text or sheet name.
 */
function escapeMarkdown(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/[\\|`*_~[\]]/g, '\\$&')
    .replace(/\r\n?|\n/g, '<br>');
}

/**
 * Preserves every data row when the parser did not identify a header.
 * @param table Extracted rows, which may have different widths.
 */
function renderTable({ rows, headerRows }: ExtractedTable) {
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);

  if (!width) {
    return '_Empty table_';
  }

  const columns = Array.from({ length: width }, (_, i) => `Column ${i + 1}`);
  const header = headerRows ? rows[0] : columns;
  const lines = [
    `| ${columns.map((_, i) => escapeMarkdown(header[i] ?? '')).join(' | ')} |`,
    `| ${columns.map(() => '---').join(' | ')} |`,
  ];

  for (const row of rows.slice(headerRows ? 1 : 0)) {
    lines.push(`| ${row.map(escapeMarkdown).join(' | ')} |`);
  }

  return lines.join('\n');
}

/**
 * Builds a downloadable extraction report with embedded image previews.
 * @param contents Original extraction in source order.
 * @param imageKeys Uploaded image keys in the same order as the extraction.
 */
export function renderExtraction(
  contents: ExtractedContent[],
  imageKeys: string[][],
) {
  const sections = ['# Document extraction'];
  const definitions = [];

  for (const [index, content] of contents.entries()) {
    const { metadata, blocks, tables, images, vectorGraphics } = content;
    let title = `Content ${index + 1}`;

    if (metadata.pageNumber !== undefined) {
      title = `Page ${metadata.pageNumber}`;
    } else if (metadata.sheetName) {
      title = `Sheet — ${escapeMarkdown(metadata.sheetName)}`;
    }

    sections.push(`## ${title}`);

    const embedded = new Set<number>();

    for (const block of blocks) {
      if (block.type === 'table') {
        const i = block.tableIndex;

        sections.push(`### Table ${i + 1}`, renderTable(tables[i]));
        continue;
      }

      if (block.type === 'rule') {
        sections.push('---');
        continue;
      }

      if (block.type === 'heading') {
        const depth = Math.min(6, 2 + Math.max(1, block.level ?? 1));

        sections.push(`${'#'.repeat(depth)} ${escapeMarkdown(block.text)}`);
        continue;
      }

      if (block.type === 'list_item') {
        const indent = '  '.repeat(Math.max(0, (block.level ?? 1) - 1));

        sections.push(
          `${indent}${block.marker ?? '-'} ${escapeMarkdown(block.text)}`,
        );
        continue;
      }

      if ('text' in block) {
        // Keep code, fallback grids and literal document text intact.
        sections.push(block.text.replace(/^/gm, '    '));
        continue;
      }

      const i = block.imageIndex;
      const image = images[i];
      const id = `image-${index + 1}-${i + 1}`;
      const key = imageKeys[index][i];

      sections.push(
        `### Image ${i + 1}`,
        `\`${key}\``,
        `![Image ${i + 1}][${id}]`,
      );

      // Put the binary payloads after all readable content.
      if (!embedded.has(i)) {
        embedded.add(i);
        definitions.push(
          `[${id}]: data:${image.mimeType};base64,${image.bytes.toString('base64')}`,
        );
      }
    }

    if (vectorGraphics) {
      const { shapes, lines } = vectorGraphics;

      sections.push(
        `Vector graphics: ${shapes.length} shapes, ${lines.length} lines`,
      );
    }
  }

  return [...sections, ...definitions].join('\n\n') + '\n';
}
