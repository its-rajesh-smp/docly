import type {
  ExtractedBlock,
  ExtractedImage,
  ParsedContent,
  ExtractedTable,
} from '../extraction.types.js';
import { normalizeTable } from '../utils/normalize-table.js';

/**
 * Extracts Word content without assuming fixed pagination.
 * @param bytes Original DOCX bytes.
 */
export async function parseDocx(bytes: Buffer): Promise<ParsedContent[]> {
  const { default: mammoth } = await import('mammoth');
  const { load } = await import('cheerio');
  const images: ExtractedImage[] = [];
  const tables: ExtractedTable[] = [];
  const blocks: ExtractedBlock[] = [];

  const html = await mammoth.convertToHtml(
    { buffer: bytes },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const bytes = await image.read();
        const imageIndex = images.length;

        images.push({
          bytes,
          mimeType: image.contentType,
        });

        return { src: String(imageIndex) };
      }),
    },
  );

  const $ = load(html.value);

  const body = $('body').contents();
  type Node = (typeof body)[number];

  /**
   * Emits text on either side of inline images separately, preserving DOM order.
   * @param node Current node from Mammoth's HTML.
   */
  function visit(node: Node) {
    if (node.type === 'tag' && node.name === 'img') {
      blocks.push({ type: 'image', imageIndex: Number($(node).attr('src')) });
      return;
    }

    if (node.type === 'tag' && node.name === 'table') {
      const table = $(node);
      const declared = table.children('thead').children('tr').length;
      const first = table.children('tbody').children('tr').first();
      const headerRows = declared || (first.children('th').length ? 1 : 0);
      const rows = table
        .children('thead,tbody,tfoot')
        .children('tr')
        .toArray()
        .map((row) =>
          $(row)
            .children('td,th')
            .toArray()
            .map((cell) => ({
              text: $(cell).text(),
              rowspan: Number($(cell).attr('rowspan')) || 1,
              colspan: Number($(cell).attr('colspan')) || 1,
            })),
        );

      blocks.push({ type: 'table', tableIndex: tables.length });
      tables.push(normalizeTable(rows, { headerRows, compact: true }));

      // Cell text is already in the table. Keep embedded images alongside it.
      $(node).find('img').toArray().forEach(visit);
      return;
    }

    if (node.type !== 'tag') {
      return;
    }

    const element = $(node);
    let text = '';

    /**
     * Keeps inline formatting runs together within the enclosing paragraph.
     */
    function flush() {
      if (text.trim()) {
        if (element.is('h1,h2,h3,h4,h5,h6')) {
          blocks.push({
            type: 'heading',
            text,
            level: Number(element.prop('tagName')?.slice(1)),
          });
        } else if (element.is('li')) {
          blocks.push({
            type: 'list_item',
            text,
            level: element.parents('ul,ol').length,
          });
        } else {
          blocks.push({ type: 'paragraph', text });
        }
      }

      text = '';
    }

    /**
     * Splits only at embedded images and nested structural elements.
     * @param child Inline content or nested block.
     */
    function read(child: Node) {
      if (child.type === 'text') {
        text += child.data;
      } else if (child.type === 'tag') {
        if (child.name === 'br') {
          text += '\n';
        } else if ($(child).is('img,table,p,ul,ol,li,h1,h2,h3,h4,h5,h6')) {
          flush();
          visit(child);
        } else {
          child.children.forEach(read);
        }
      }
    }

    node.children.forEach(read);
    flush();
  }

  body.toArray().forEach(visit);

  return [{ metadata: {}, blocks, tables, images }];
}
