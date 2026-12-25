import JSZip from 'jszip';
import { load } from 'cheerio';

const namespace =
  'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';

/**
 * ExcelJS matches literal xdr: tags. Some writers use the same namespace
 * as the default, which makes ExcelJS discard the drawing and fail on its anchors.
 * @param bytes Original workbook, never modified in S3.
 * @returns A compatible in-memory copy only when the workbook needs repair.
 * @throws If the workbook is not a readable ZIP archive.
 */
export async function normalizeWorkbook(bytes: Buffer) {
  const zip = await JSZip.loadAsync(bytes);
  let changed = false;

  for (const file of zip.file(/^xl\/drawings\/drawing\d+\.xml$/)) {
    const xml = await file.async('string');
    const $ = load(xml, { xml: true });
    const root = $('wsDr').first();

    if (root.attr('xmlns') !== namespace) {
      continue;
    }

    root.removeAttr('xmlns').attr('xmlns:xdr', namespace);

    for (const element of $('*').toArray()) {
      if (element.type === 'tag' && !element.name.includes(':')) {
        element.name = 'xdr:' + element.name;
      }
    }

    zip.file(file.name, $.xml());
    changed = true;
  }

  // ExcelJS resolves table relationships by literal relative path.
  for (const file of zip.file(/^xl\/(worksheets|drawings)\/_rels\/.*\.rels$/)) {
    const xml = await file.async('string');
    const relative = xml.replace(
      /Target="\/xl\/(tables|media)\//g,
      'Target="../$1/',
    );

    if (relative !== xml) {
      zip.file(file.name, relative);
      changed = true;
    }
  }

  return changed
    ? zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
    : bytes;
}
