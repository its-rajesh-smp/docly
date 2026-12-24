const TEXT_BATCH_SIZE = 32;

export type DocumentInput = string | { mimeType: string; data: string };

/**
 * Groups adjacent text inputs and sends images separately in document order.
 * @param inputs Text or base64-encoded images to embed.
 */
export function* documentBatches(inputs: DocumentInput[]) {
  let values: string[] = [];
  for (const input of inputs) {
    if (typeof input === 'string') {
      values.push('title: none | text: ' + input);
      if (values.length === TEXT_BATCH_SIZE) {
        yield { values };
        values = [];
      }
    } else {
      if (values.length) yield { values };
      values = [];
      // Google pairs inline data with a corresponding empty text value.
      yield { values: [''], image: input };
    }
  }
  if (values.length) yield { values };
}
