import type {
  ExtractedBlock,
  ExtractedImage,
  ParsedContent,
} from '../extraction.types.js';
import { normalizeTable } from '../utils/normalize-table.js';

/**
 * Separates Word tables from prose before chunking. Word pagination varies
 * with the renderer, so the whole document is a single source.
 * @param bytes Original DOCX archive.
 * @returns Tables, continuous prose and embedded images in recovery order.
 * @throws If the Word archive cannot be converted to HTML.
 */
export async function parseDocx(bytes: Buffer): Promise<ParsedContent[]> {
  const { default: mammoth } = await import('mammoth');
  const { load } = await import('cheerio');
  const images: ExtractedImage[] = [];

  const html = await mammoth.convertToHtml(
    { buffer: bytes },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        // Keep the original bytes instead of re-encoding inline HTML previews.
        const data = await image.read();

        images.push({
          bytes: data,
          mimeType: image.contentType,
          source: 'embedded',
        });

        return { src: '' };
      }),
    },
  );

  const $ = load(html.value);
  const blocks: ExtractedBlock[] = [];
  const tables = [];

  for (const element of $('table').toArray()) {
    const table = $(element);
    const rows = table
      .find('tr')
      .toArray()
      .map((row) =>
        $(row)
          .children('td,th')
          .toArray()
          .map((cell) => $(cell).text()),
      );

    if (rows.length) {
      blocks.push({ type: 'table', tableIndex: tables.length });
      tables.push(normalizeTable(rows));
    }

    // Cell paragraphs would otherwise appear twice, as text and as table data.
    table.remove();
  }

  const paragraphs = $('p,h1,h2,h3,h4,h5,h6,li')
    .toArray()
    .map((element) => $(element).text());
  const text = paragraphs.join('\n');

  if (text.trim()) {
    blocks.push({ type: 'paragraph', text });
  }

  for (const imageIndex of images.keys()) {
    blocks.push({ type: 'image', imageIndex });
  }

  return [{ metadata: {}, blocks, tables, images }];
}
