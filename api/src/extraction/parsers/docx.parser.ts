import type {
  ExtractedImage,
  ExtractedContent,
  ExtractedTable,
} from '../extraction.types.js';

/**
 * Extracts Word content without assuming fixed pagination.
 * @param bytes Original DOCX bytes.
 */
export async function parseDocx(bytes: Buffer): Promise<ExtractedContent[]> {
  const { default: mammoth } = await import('mammoth');
  const { load } = await import('cheerio');
  const images: ExtractedImage[] = [];
  const tables: ExtractedTable[] = [];

  const html = await mammoth.convertToHtml(
    { buffer: bytes },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        images.push({
          bytes: await image.read(),
          mimeType: image.contentType,
        });

        return { src: '' };
      }),
    },
  );

  const $ = load(html.value);

  $('table').each((_, element) => {
    const rows = $(element)
      .find('tr')
      .toArray()
      .map((row) =>
        $(row)
          .children('td,th')
          .toArray()
          .map((cell) => $(cell).text()),
      );

    tables.push({ rows });
    $(element).remove();
  });

  const text = $('p,h1,h2,h3,h4,h5,h6,li')
    .toArray()
    .map((element) => $(element).text())
    .join('\n');

  return [{ metadata: {}, text, tables, images }];
}
