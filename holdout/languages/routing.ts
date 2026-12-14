import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extract } from "../../api/dist/rag/extract.js";
const read = (name: string) => readFileSync("vision/files/" + name + ".pdf");
let calls = 0;
async function mock() {
  calls++;
  return "scanned text";
}
const native = await extract(read("text"), "application/pdf", mock);
assert.equal(calls, 0);
assert.match(native[0].content, /31582/);
const mixed = await extract(read("mixed"), "application/pdf", mock);
assert.equal(calls, 1);
assert.deepEqual(mixed, [
  { locator: "Page 1", content: "Product packaging" },
  { locator: "Page 3", content: "scanned text" },
]);
await assert.rejects(
  extract(read("mixed"), "application/pdf", async () => {
    throw Error("offline");
  }),
  /OCR failed on page 3/,
);
