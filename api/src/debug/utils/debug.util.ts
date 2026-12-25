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
 * Renders normalized columns and leaves missing values blank.
 * @param table Header names and aligned data rows.
 */
function renderTable({ columns, rows }: ExtractedTable) {
  if (!columns.length) {
    return '_Empty table_';
  }

  const lines = [
    `| ${columns.map(escapeMarkdown).join(' | ')} |`,
    `| ${columns.map(() => '---').join(' | ')} |`,
  ];

  for (const row of rows) {
    lines.push(
      `| ${row.map((cell) => escapeMarkdown(cell ?? '')).join(' | ')} |`,
    );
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
    const { metadata, blocks, tables, images } = content;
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

        const table = tables[i];
        const pages = table.sourcePages;
        const span = pages.length ? ` (pages ${pages.join(', ')})` : '';

        sections.push(`### Table ${i + 1}${span}`, renderTable(table));

        continue;
      }

      if (block.type === 'markdown') {
        sections.push(block.text);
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
  }

  return [...sections, ...definitions].join('\n\n') + '\n';
}
