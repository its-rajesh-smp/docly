import * as canvasModule from '@napi-rs/canvas';
import { getDocumentProxy, extractImages, extractTextItems } from 'unpdf';
import { createCanvas, Path2D, DOMMatrix, ImageData } from '@napi-rs/canvas';
import { OPS, Util, type PDFPageProxy } from 'unpdf/pdfjs';

// Direct page.render bypasses unpdf's renderPageAsImage setup. Pattern fills
// need the internal canvas factory and a full DOMMatrix, even when a stub exists.
Reflect.set(globalThis, Symbol.for('unpdf.canvasModule'), canvasModule);
for (const [name, value] of Object.entries({ Path2D, DOMMatrix, ImageData })) {
  if (name === 'DOMMatrix' || !(name in globalThis))
    Object.defineProperty(globalThis, name, {
      value,
      configurable: true,
      writable: true,
    });
}
type Region = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  indices: number[];
};

function group(regions: Region[], box: Region) {
  // Nearby strokes (including disconnected handwriting) belong to one drawing.
  for (let i = regions.length - 1; i >= 0; i--) {
    const other = regions[i];
    if (
      other.left > box.right + 5 ||
      other.right < box.left - 5 ||
      other.top > box.bottom + 5 ||
      other.bottom < box.top - 5
    )
      continue;
    box.left = Math.min(other.left, box.left);
    box.top = Math.min(other.top, box.top);
    box.right = Math.max(other.right, box.right);
    box.bottom = Math.max(other.bottom, box.bottom);
    box.indices.push(...other.indices);
    regions.splice(i, 1);
  }
  regions.push(box);
}

async function drawings(page: PDFPageProxy) {
  const { fnArray, argsArray } = await page.getOperatorList();
  const viewport = page.getViewport({ scale: 1 });
  let matrix = viewport.transform;
  const stack: number[][] = [];
  const regions: Region[] = [];
  for (const [i, op] of fnArray.entries()) {
    const args = argsArray[i];
    if (op === OPS.save || op === OPS.paintFormXObjectBegin) stack.push(matrix);
    if (op === OPS.restore || op === OPS.paintFormXObjectEnd)
      matrix = stack.pop() ?? viewport.transform;
    if (op === OPS.transform) matrix = Util.transform(matrix, args);
    if (op === OPS.paintFormXObjectBegin && args[0])
      matrix = Util.transform(matrix, args[0]);
    if (op !== OPS.constructPath || args[0] === OPS.endPath || !args[2])
      continue;
    const [x, y, r, b] = args[2];
    const [a, c, d, e, tx, ty] = matrix;
    const left = tx + Math.min(a * x, a * r) + Math.min(d * y, d * b);
    const top = ty + Math.min(c * x, c * r) + Math.min(e * y, e * b);
    const right = tx + Math.max(a * x, a * r) + Math.max(d * y, d * b);
    const bottom = ty + Math.max(c * x, c * r) + Math.max(e * y, e * b);
    if (
      right < 0 ||
      bottom < 0 ||
      left > viewport.width ||
      top > viewport.height
    )
      continue;
    if (
      (right - left) * (bottom - top) >
      viewport.width * viewport.height * 0.95
    )
      continue;
    group(regions, { left, top, right, bottom, indices: [i] });
  }
  return regions.filter((r) => r.right - r.left >= 6 && r.bottom - r.top >= 4);
}

const skip = new Set(
  Object.entries(OPS)
    .filter(([name]) => /showText|showSpacedText|^paint.*Image/i.test(name))
    .map(([, op]) => Number(op)),
);

export async function readPdf(bytes: Buffer) {
  const doc = await getDocumentProxy({
    data: new Uint8Array(bytes),
    disableFontFace: true,
  });
  const images = [];
  try {
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      for (const image of await extractImages(doc, pageNumber, {
        format: 'png',
      })) {
        images.push({
          format: 'png',
          pageNumber,
          data: Buffer.from(image.data),
        });
      }
      const page = await doc.getPage(pageNumber);
      for (const region of await drawings(page)) {
        const { left, top, right, bottom, indices } = region;
        const scale = Math.min(8, 1800 / Math.max(right - left, bottom - top));
        const canvas = createCanvas(
          Math.ceil((right - left) * scale) + 16,
          Math.ceil((bottom - top) * scale) + 16,
        );
        const selected = new Set(indices);
        const ctx = canvas.getContext('2d');
        await page.render({
          canvas: null,
          canvasContext: ctx as unknown as CanvasRenderingContext2D,
          viewport: page.getViewport({
            scale,
            offsetX: 8 - left * scale,
            offsetY: 8 - top * scale,
          }),
          operationsFilter: (i, list) => {
            const op = list.fnArray[i];
            if (op === OPS.constructPath)
              return selected.has(i) || list.argsArray[i][0] === OPS.endPath;
            return !skip.has(op);
          },
        }).promise;
        if (
          !ctx
            .getImageData(0, 0, canvas.width, canvas.height)
            .data.some((value) => value < 245)
        )
          continue;
        images.push({
          format: 'png',
          pageNumber,
          data: canvas.toBuffer('image/png'),
          bounds: [left, top, right, bottom],
        });
      }
      page.cleanup();
    }
    return { images, items: (await extractTextItems(doc)).items };
  } finally {
    await doc.loadingTask.destroy();
  }
}
