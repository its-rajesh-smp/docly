import type {
  ExtractedContent,
  ExtractedTable,
} from '../../extraction/extraction.types.js';

export interface DebugRecord {
  images: { s3Key: string; description: string | null }[];
  tables: { summary: string | null }[];
}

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
 * Builds the S3 extraction report with embedded image previews.
 * @param contents Original extraction in source order.
 * @param records Table summaries and uploaded image references in extraction order.
 * @param summary Document overview shown above the source pages.
 */
export function renderExtraction(
  contents: ExtractedContent[],
  records: DebugRecord[],
  summary: string | null,
) {
  const sections = ['# Document extraction', '## Document summary'];
  const definitions = [];

  // Keep model output literal, including any Markdown copied from the document.
  sections.push(
    summary
      ? summary.replace(/^/gm, '    ')
      : '_Document summary unavailable._',
  );

  for (const [index, content] of contents.entries()) {
    const { metadata, blocks, tables, images, vectorGraphics } = content;
    let title = `Content ${index + 1}`;

    if (metadata.pageNumber !== undefined) {
      title = `Page ${metadata.pageNumber}`;
    } else if (metadata.sheetName) {
      title = `Sheet — ${escapeMarkdown(metadata.sheetName)}`;
    }

    sections.push(`## ${title}`);

    sections.push(`_Text chunks: ${content.chunks.length}_`);

    const embedded = new Set<number>();

    for (const block of blocks) {
      if (block.type === 'table') {
        const i = block.tableIndex;

        const table = tables[i];
        const pages = table.sources?.map((source) => source.pageNumber);
        const span = pages ? ` (pages ${pages.join(', ')})` : '';

        if (table.headingPath?.length) {
          sections.push(
            `_Section: ${table.headingPath.map(escapeMarkdown).join(' / ')}_`,
          );
        }

        sections.push(`### Table ${i + 1}${span}`, renderTable(table));

        const { summary } = records[index].tables[i];

        if (summary) {
          sections.push(
            '**Gemini table summary**',
            summary.replace(/^/gm, '    '),
          );
        } else {
          sections.push('_Table summary unavailable._');
        }

        if (table.recoveredColumns?.length) {
          const names = table.recoveredColumns.map((column) =>
            escapeMarkdown(table.columns[column]),
          );

          sections.push(`_Labels from context: ${names.join(', ')}_`);
        }

        continue;
      }

      if (block.type === 'table_continuation') {
        sections.push(
          `_Continues Table ${block.sourceTableIndex + 1} on page ${block.sourcePage}._`,
        );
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
      const { s3Key, description } = records[index].images[i];

      sections.push(
        `### Image ${i + 1} (${image.source})`,
        `\`${s3Key}\``,
        `![Image ${i + 1}][${id}]`,
      );

      // Indent untrusted transcriptions so image text cannot inject Markdown links or HTML.
      if (description) {
        sections.push(
          '**Gemini description**',
          description.replace(/^/gm, '    '),
        );
      } else {
        sections.push('_Image description unavailable._');
      }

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
